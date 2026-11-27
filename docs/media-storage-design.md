# 媒体存储改造设计（S3 兼容对象存储 + 数据库元数据）

状态：设计稿，待评审后实施。
背景：误提交的 21 个图片/视频已从 Git 历史与远端分支清除；`*.png/*.jpg/*.mp4/...` 已写入 `.gitignore`。两个 seed 脚本原先依赖仓库内的素材文件，目前处于停用状态，靠本方案恢复。

## 1. 目标与原则

1. 二进制字节只存在于对象存储（S3 / MinIO / R2），永不进入 Git。
2. 数据库是元数据的唯一事实来源：URL、尺寸、时长、大小、哈希、归属、状态。
3. 开发体验不变：`STORAGE_BACKEND=local` 继续用本地文件系统，但同样写 `media_assets` 表。
4. 前端改动尽量小：现有 `prompt_assets.url` 继续可用，新增 `media_asset_id` 只做溯源与生命周期管理。
5. 迁移可重复执行、可 dry-run、可回滚。

## 2. 现状

| 位置 | 现状 | 问题 |
| --- | --- | --- |
| `app/services/storage.py` | `LocalStorage.save()` 写 `settings.media_root`，返回 `StoredFile` | 只有本地实现；`storage_backend` 配置项已有但没接实现 |
| `app/api/v1/media.py` | `POST /api/v1/media/upload`，multipart 直传后端 | 大视频占后端带宽/内存，无法直传对象存储 |
| `app/models/prompt.py` | `PromptAsset` 存 `url/thumb_url/width/height/duration` | 没有素材表，无法追踪上传者、状态、去重、删除 |
| `backend/scripts/seed_dance_prompts.py` / `seed_image_edit_prompts.py` | 从 `scripts/data/...` 复制素材到 `media/` | 素材已移出仓库，运行报 `Missing bundled asset` |
| `.env.example` | 已有 `STORAGE_BACKEND=local`，注释预留 s3 | 缺少 S3 相关变量 |
| `README.md` | 已标注 S3/DB 待接入 | — |

## 3. 总体架构

```
浏览器                 后端 API                   对象存储             数据库
  |--1. 申请上传意图---->|                                              |
  |<--2. key + 预签名URL-|--- 创建 MediaAsset(pending) ----------------->|
  |--3. PUT 文件直传------------------------------->|                    |
  |--4. 确认上传完成---->|                                              |
  |                     |---head_object / 校验大小与哈希---------------->|
  |                     |---更新 MediaAsset(ready)、尺寸/时长 ---------->|
  |--5. 发布提示词------->|                                              |
  |                     |---PromptAsset.url = media.public_url ------->|
  |--6. 列表/详情-------->|                                              |
  |<--url（CDN 或签名）--|-----------------------------------------------|
```

本地开发时第 3 步改为 `POST /api/v1/media/upload` multipart 到后端，后端写本地文件，其余流程一致。

## 4. 数据模型

新增 `app/models/media.py`：

```python
class MediaAsset(UUIDMixin, TimestampMixin, Base):
    __tablename__ = "media_assets"
    __table_args__ = (
        UniqueConstraint("bucket", "storage_key", name="uq_media_bucket_key"),
        Index("ix_media_owner_status", "owner_id", "status"),
        Index("ix_media_prompt", "prompt_id"),
        Index("ix_media_source_ref", "source_ref"),
    )

    owner_id: Mapped[uuid.UUID] = FK("users.id", ondelete="CASCADE"), index
    prompt_id: Mapped[uuid.UUID | None] = FK("prompts.id", ondelete="SET NULL")
    kind: Mapped[str] = String(24)          # prompt_asset | poster | reference | avatar | news_cover
    source_ref: Mapped[str | None] = String(300)  # 迁移用稳定标识：dance/dance_01.mp4
    backend: Mapped[str] = String(8)        # local | s3
    bucket: Mapped[str | None] = String(128)
    storage_key: Mapped[str] = String(512)  # 不含用户原始文件名
    url: Mapped[str] = String(1000)         # 公开 URL；私有桶存逻辑 URL，读取时签名
    original_name: Mapped[str] = String(255)
    content_type: Mapped[str] = String(64)
    media_type: Mapped[str] = String(8)     # image | video
    size: Mapped[int] = Integer
    width: Mapped[int | None] = Integer
    height: Mapped[int | None] = Integer
    duration: Mapped[float | None] = Float
    sha256: Mapped[str | None] = String(64)
    status: Mapped[str] = String(12)        # pending | ready | deleted
    expires_at: Mapped[datetime | None]     # pending 超时清理
```

`PromptAsset` 增列：

```python
media_asset_id: Mapped[uuid.UUID | None] = FK("media_assets.id", ondelete="SET NULL"), index
```

保留 `url` 字段不删，避免前端和详情/瀑布流查询改动；`media_asset_id` 用于溯源、去重和级联生命周期。

`models/__init__.py` 导出 `MediaAsset`；Alembic 新增迁移 `add_media_assets`：
- upgrade：建 `media_assets`；`prompt_assets` 加 `media_asset_id` 索引与外键（SQLite 通过 batch_alter_table）。
- downgrade：反向操作，保留业务数据。

## 5. 存储抽象

`app/services/storage.py` 改成协议 + 两个实现，`storage` 由配置在启动时选择：

```python
class StorageBackend(Protocol):
    async def create_upload(self, *, content_type, size, kind, filename) -> UploadIntent: ...
    async def confirm_upload(self, key: str) -> ObjectInfo: ...
    async def save_upload_file(self, file: UploadFile) -> StoredFile: ...   # 本地 multipart 兼容
    async def delete(self, key: str) -> None: ...
    async def get_range(self, key: str, length: int) -> bytes: ...          # 取图片头读尺寸
```

- `LocalStorage`：沿用现有逻辑，写入 `media_root`，`url = media_url_prefix/key`。
- `S3Storage`：用 `boto3`（通过 `asyncio.to_thread` 包住阻塞调用，不引入 aioboto3）。
  - `generate_presigned_url("put_object", Params={Bucket, Key, ContentType}, ExpiresIn=900)`
  - `head_object` 校验 `ContentLength`，`get_object(Range="bytes=0-65535")` 读图片尺寸，`delete_object` 删除。
  - key 格式：`{env}/{yyyy}/{mm}/{uuid4hex}.{ext}`，禁止使用用户原始文件名做 key。

`UploadIntent` 含 `asset_id, key, upload_url, method, headers, expires_in, public_url`。

## 6. 配置

`Settings` 增加：

```python
s3_endpoint_url: str | None = None      # MinIO/R2 自定义域名；AWS 可留空
s3_bucket: str | None = None
s3_region: str = "auto"
s3_access_key_id: str | None = None
s3_secret_access_key: SecretStr | None = None
s3_public_base_url: str | None = None  # CDN 或 R2 public domain
s3_presign_ttl_seconds: int = 900
s3_use_ssl: bool = True
upload_max_pending_minutes: int = 60
```

`model_validator`：当 `storage_backend == "s3"` 时必须提供 bucket / access key / secret / public base url，否则启动失败并给出明确报错。密钥用 `SecretStr`，禁止写日志。

`backend/.env.example` 增加上述变量与注释；`docker-compose.yml` 增加 `minio` 服务（9000 API / 9001 Console、命名卷、healthcheck），并把变量透传给 `api`。

依赖：`backend/pyproject.toml` 增加 `boto3`。

## 7. API

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/api/v1/media/upload-intents` | 申请上传意图；入参 `filename, content_type, size, kind, sha256?`；返回 `UploadIntent` |
| POST | `/api/v1/media/upload` | 兼容路径：multipart 到后端（本地开发/小文件），返回现有 `MediaUploadResponse` 形状 |
| POST | `/api/v1/media/{asset_id}/complete` | 确认上传：head 校验 + 尺寸读取 + `status=ready`；返回 `MediaAssetRead` |
| GET | `/api/v1/media/mine` | 我上传的素材（分页） |
| GET | `/api/v1/media/{asset_id}` | 详情；公开素材已绑定已发布 prompt 时可匿名读，否则需本人 |
| DELETE | `/api/v1/media/{asset_id}` | 软删除 + 删对象；被已发布 prompt 引用时拒绝或先解绑 |

新增 schema `app/schemas/media.py`：`UploadIntentCreate/Read`、`MediaAssetRead`、`MediaCompleteResult`。保留 `MediaUploadResponse` 字段不变。

校验规则：
- 内容类型白名单复用 `IMAGE_TYPES` / `VIDEO_TYPES`；扩展名与 MIME 必须匹配。
- 大小上限沿用 `max_image_mb` / `max_video_mb`。
- 预签名 URL 有效期 15 分钟；pending 超过 `upload_max_pending_minutes` 由定时任务清理（删对象 + 删记录）。
- 桶 CORS 只允许前端域名；私有桶读 URL 用短时效签名，公开桶走 CDN 域名。

## 8. 前端改动

- `src/lib/api.ts` 增加 `uploadMedia(file)`：
  1. `POST /media/upload-intents`
  2. `fetch(upload_url, { method: "PUT", body: file, headers })`
  3. `POST /media/{asset_id}/complete`
  4. 返回 `url`，形状与现有 `MediaUploadResponse` 一致。
- `publish-form.tsx` / `news-editor.tsx` / 头像上传改调新 helper；其余页面零改动，因为 `PromptAsset.url` 不变。
- `types.ts` 增加 `MediaAsset` 类型（可选）。

## 9. 迁移方案

目标：把原本随仓库提供的素材（现在只存在于操作者本地，如 `D:/code/...`）迁到对象存储，并让 seed 脚本不再依赖仓库内文件。

`backend/scripts/migrate_media_to_s3.py`：

1. 参数：`--source <目录>`（必填，指向旧的 `backend/scripts/data` 目录）、`--dry-run`、`--force`。
2. 扫描 `dance/posters/*.jpg`、`dance/videos/*.mp4`、`image-edit/images/*.png`，按文件计算 sha256。
3. dry-run 输出：文件 → 目标 key → 对应 manifest 条目 → 是否已存在（按 `source_ref` + sha256 判重）。
4. 正式执行：上传对象 → 创建/更新 `MediaAsset(source_ref, storage_key, url, 尺寸, 时长, sha256, status=ready)`。
5. 更新数据库中已有 `PromptAsset.url` / `thumb_url`（按 `source_ref` 或原文件名匹配），并写 `media_asset_id`。
6. 生成映射文件 `backend/scripts/data/media-map.json`（只含 key/url/尺寸，不含二进制），作为仓库内可提交的数据源。
7. 校验：对每个条目 head_object，确认 size 与 sha256 一致；失败项列出并保留原记录。

seed 脚本改造：
- `seed_dance_prompts.py` / `seed_image_edit_prompts.py` 删除 `shutil.copy2/copyfile` 与 `DATA_DIR/posters|videos|images` 读取。
- 改为从 `media-map.json` / `MediaAsset(source_ref)` 取 URL 与元数据；缺失时打印清晰错误并跳过该条（不再崩溃）。
- manifest.json 只保留文本与 `source_ref` 字段。

回滚：迁移前备份数据库；`media_assets` 迁移可整表 downgrade；对象存储侧用带 `migrated/` 前缀的 key，便于批量删除。

## 10. 分阶段实施

| 阶段 | 内容 | 完成标志 |
| --- | --- | --- |
| P1 | Alembic 迁移 + `MediaAsset` 模型 + schema | `alembic upgrade head` 可升可降，测试通过 |
| P2 | `StorageBackend` 抽象 + `LocalStorage` 写库 | 现有上传流程行为不变且落库 |
| P3 | `S3Storage` + 上传意图/确认接口 + 配置校验 | MinIO 下走完上传 → 发布 → 详情全流程 |
| P4 | 前端 helper 改造 + 私有桶签名 URL | 发布表单、资讯封面可直传 |
| P5 | 迁移脚本 + seed 脚本改写 + `media-map.json` | 两个 seed 脚本可在无本地素材时跑通 |
| P6 | 清理任务、删除接口、限流与配额、监控 | 孤儿对象自动清理；删除 prompt 不残留对象 |

测试：`tests/test_media_storage.py` 用 moto 或本地 MinIO 覆盖 presign、大小/MIME 校验、重复上传、迁移幂等；`smoke_test.py` 增加媒体落库断言，并确认测试不会把文件写进 git 跟踪目录。

## 11. 开放问题（实施前确认）

1. 桶是公开读还是私有读？私有读需签名 URL 与 CDN 缓存策略。
2. 是否需要缩略图/视频封面自动生成（ffmpeg），还是由上传方提供 poster？
3. 是否限制单用户总配额与月度流量？
4. 是否启用服务端去重（按 sha256）以及跨用户共享对象？
5. 生产对象存储选 AWS S3、Cloudflare R2 还是 MinIO 自建？
