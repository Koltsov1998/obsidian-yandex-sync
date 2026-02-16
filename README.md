# Obsidian ↔️ Yandex Object Storage Sync

Sync your Obsidian vault to Yandex Cloud Object Storage (S3-compatible).

## 🏗️ Architecture

```
┌──────────────┐         ┌──────────────────┐         ┌──────────────┐
│   Obsidian   │   S3    │ Yandex Object    │  Read   │   OpenClaw   │
│    Plugin    │ ───────>│    Storage       │ ───────>│   Assistant  │
│              │         │  (S3-compatible) │         │              │
└──────────────┘         └──────────────────┘         └──────────────┘
```

## ✨ Benefits

- **Full vault sync** - not just tasks, entire vault available
- **Real files** - I can read your actual markdown, not just parsed data
- **Backup** - automatic cloud backup of your notes
- **Multi-device** - sync across devices
- **S3-compatible** - portable to AWS, MinIO, etc.

## 📦 Components

1. **Obsidian Plugin** - syncs vault files to Yandex Object Storage
2. **Reader Script** - OpenClaw reads from storage to check tasks
3. **Yandex Cloud setup** - bucket configuration

## 🚀 Setup Guide

### 1. Yandex Cloud Setup

#### Create Bucket
1. Go to https://console.cloud.yandex.ru/
2. Navigate to Object Storage
3. Create new bucket: `obsidian-vault-[your-name]`
4. Set access: **Private** (we'll use API keys)
5. Note the bucket name

#### Create Service Account
1. Go to IAM → Service Accounts
2. Create service account: `obsidian-sync`
3. Assign role: `storage.editor`
4. Create static access key
5. **Save these** (you'll need them):
   - Access Key ID
   - Secret Access Key

### 2. Plugin Installation

```bash
cd obsidian-plugin
npm install
npm run build
```

Copy to your vault:
```
YourVault/.obsidian/plugins/yandex-sync/
  ├── manifest.json
  ├── main.js
```

### 3. Plugin Configuration

In Obsidian Settings → Yandex Sync:

- **Endpoint**: `https://storage.yandexcloud.net`
- **Bucket**: Your bucket name
- **Access Key ID**: From step 1
- **Secret Access Key**: From step 1
- **Region**: `ru-central1`
- **Sync Folder**: Leave empty for full vault, or specify (e.g., `Daily/`)

### 4. OpenClaw Integration

I'll read directly from your Yandex Object Storage.

Set environment variables in `.openclaw/config`:
```bash
YANDEX_S3_ENDPOINT=https://storage.yandexcloud.net
YANDEX_S3_BUCKET=obsidian-vault-yourname
YANDEX_S3_ACCESS_KEY=YourAccessKey
YANDEX_S3_SECRET_KEY=YourSecretKey
YANDEX_S3_REGION=ru-central1
```

Or I'll prompt you for them when needed.

## 🔐 Security

- **Never commit credentials** to git
- Use IAM service account, not your personal keys
- Bucket should be private
- Consider encryption at rest (Yandex supports it)

## 📊 Features

### Obsidian Plugin
- ✅ Auto-sync on file change
- ✅ Manual sync button
- ✅ Selective folder sync
- ✅ .gitignore-style exclusions
- ✅ Conflict detection
- ✅ Progress indicators

### OpenClaw Reader
- ✅ Read daily notes
- ✅ Parse tasks
- ✅ Search across all notes
- ✅ Access any file in vault
- 🔄 Two-way sync (future)

## 🛠️ Usage

### From Obsidian
Plugin syncs automatically on file changes (configurable debounce).

Manual sync: Click sync icon or use command palette.

### From OpenClaw
I can read your vault anytime:
```javascript
// During heartbeats, I'll:
// 1. List files in bucket
// 2. Download today's daily note
// 3. Parse tasks
// 4. Remind you of important ones
```

Check tasks manually:
```bash
node reader.js check-tasks
```

Browse vault:
```bash
node reader.js list
node reader.js read "2024-01-15.md"
node reader.js search "important"
```

## 📁 File Structure

```
obsidian-yandex-sync/
├── obsidian-plugin/          # Obsidian plugin source
│   ├── main.ts
│   ├── manifest.json
│   └── package.json
├── reader.js                 # OpenClaw reader script
├── package.json
└── README.md
```

## 🔄 Sync Strategy

### Initial Sync
1. Plugin uploads all files to bucket
2. Preserves folder structure
3. Shows progress

### Incremental Sync
1. File modified in Obsidian → upload to S3
2. Debounced (waits 5s after last change)
3. Only uploads changed files

### Conflict Resolution (Future)
- Timestamp-based
- Manual merge option
- Local backup before overwrite

## 💰 Costs

Yandex Object Storage pricing (as of 2024):
- Storage: ~2.28 ₽/GB/month (~$0.025/GB)
- API requests: ~0.285 ₽/1000 requests (~$0.003/1000)

Typical Obsidian vault (100MB, 1000 files, sync 10x/day):
- Storage: ~0.23 ₽/month
- Requests: ~0.09 ₽/month
- **Total: ~0.32 ₽/month (~$0.003)** ✨

Basically free.

## 🌐 Endpoints

Yandex Object Storage regions:
- **ru-central1**: `https://storage.yandexcloud.net` (default)

For other regions, check: https://cloud.yandex.com/docs/storage/

## 🐛 Troubleshooting

**403 Forbidden:**
- Check access key permissions
- Verify service account has `storage.editor` role
- Confirm bucket name is correct

**Connection timeout:**
- Check endpoint URL
- Verify network access to Yandex Cloud
- Try from different network

**Files not appearing:**
- Check sync is enabled in plugin
- Look at Obsidian console (Ctrl+Shift+I)
- Verify credentials in plugin settings

## 🔮 Roadmap

- [ ] Encryption at rest
- [ ] Selective file/folder sync with patterns
- [ ] Version history
- [ ] Two-way sync (download from cloud)
- [ ] Multi-device conflict resolution
- [ ] Sync status dashboard
- [ ] Bandwidth limiting
- [ ] Webhook notifications on sync

## 📚 Resources

- [Yandex Object Storage Docs](https://cloud.yandex.com/docs/storage/)
- [S3 API Compatibility](https://cloud.yandex.com/docs/storage/s3/)
- [Obsidian Plugin API](https://docs.obsidian.md/Plugins/Getting+started/Build+a+plugin)

## 📄 License

MIT
