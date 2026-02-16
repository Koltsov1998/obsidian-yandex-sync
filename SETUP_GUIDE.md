# Complete Setup Guide

## Step-by-Step: From Zero to Synced

### Part 1: Yandex Cloud Setup (5 minutes)

#### 1. Create Yandex Cloud Account
Go to https://console.cloud.yandex.ru/ and sign up if you haven't.

#### 2. Create Object Storage Bucket
1. In console, go to **"Object Storage"**
2. Click **"Create bucket"**
3. Settings:
   - Name: `obsidian-vault-yourname` (must be unique)
   - Storage class: **Standard**
   - Access: **Private**
   - Encryption: Optional (recommended for sensitive notes)
4. Click **"Create"**

#### 3. Create Service Account
1. Go to **"IAM" → "Service accounts"**
2. Click **"Create service account"**
3. Name: `obsidian-sync`
4. Add role: **storage.editor** (allows read/write to Object Storage)
5. Click **"Create"**

#### 4. Generate Access Keys
1. Open the service account you just created
2. Go to **"Access keys"** tab
3. Click **"Create new key"** → **"Static access key"**
4. **IMPORTANT:** Copy and save both:
   - **Access Key ID** (starts with `YCAJE...`)
   - **Secret Key** (starts with `YC...`)
   
   You won't be able to see the secret key again!

**✅ Yandex Cloud setup complete!**

---

### Part 2: Obsidian Plugin Setup

#### 1. Get the Plugin Files

From this repo:
```bash
cd obsidian-plugin
npm install
npm run build
```

This creates `main.js` from `main.ts`.

#### 2. Install in Obsidian

Find your vault's plugin folder:
- **Windows**: `C:\Users\YourName\Documents\YourVault\.obsidian\plugins\`
- **Mac**: `~/Documents/YourVault/.obsidian/plugins/`
- **Linux**: `~/Documents/YourVault/.obsidian/plugins/`

Create folder:
```
.obsidian/plugins/yandex-sync/
```

Copy these 3 files there:
- `manifest.json`
- `main.js` (the compiled file from `dist/` or root after build)
- `styles.css` (if you create one, optional)

#### 3. Enable Plugin

1. Open Obsidian
2. Settings → **Community plugins**
3. Turn off **Safe mode** (if needed)
4. Scroll down and **enable "Yandex Cloud Sync"**

#### 4. Configure Credentials

Settings → **Yandex Cloud Sync**:

- **Endpoint**: `https://storage.yandexcloud.net`
- **Bucket**: Your bucket name (e.g., `obsidian-vault-yourname`)
- **Access Key ID**: Paste from step Part 1.4
- **Secret Access Key**: Paste from step Part 1.4
- **Region**: `ru-central1`
- **Sync folder**: Leave empty (syncs entire vault) or specify folder like `Daily/`
- **Auto-sync**: ON (recommended)

**✅ Plugin configured!**

#### 5. Test It

1. Create a test note with tasks:
   ```markdown
   ## Test Tasks
   - [ ] Test task 1
   - [ ] Urgent task !!
   - [x] Already done
   ```

2. Click the **cloud upload icon** in left sidebar (or wait 5 seconds for auto-sync)

3. You should see: **"Vault synced to Yandex Cloud"**

---

### Part 3: OpenClaw Integration

Now I can read your vault from Yandex Cloud!

#### 1. Set Environment Variables

On the VPS where OpenClaw runs, create `.env` file:

```bash
cd /root/.openclaw/workspace/obsidian-yandex-sync
cp .env.example .env
nano .env
```

Fill in your credentials:
```bash
YANDEX_S3_ENDPOINT=https://storage.yandexcloud.net
YANDEX_S3_BUCKET=obsidian-vault-yourname
YANDEX_S3_ACCESS_KEY=YCAJExxxxxxxxxx
YANDEX_S3_SECRET_KEY=YCxxxxxxxxxxxxxxxxxx
YANDEX_S3_REGION=ru-central1
```

Save and exit (Ctrl+O, Enter, Ctrl+X in nano).

#### 2. Install Dependencies

```bash
npm install
```

#### 3. Test Reading

```bash
# Check today's tasks
node reader.js check-tasks

# List all files
node reader.js list

# Read specific file
node reader.js read "2024-01-15.md"

# Search vault
node reader.js search "important"
```

If you see your tasks, **it works!** 🎉

#### 4. Configure Heartbeat

Edit `~/.openclaw/workspace/HEARTBEAT.md`:

```markdown
## Check Tasks
Every 2-3 hours during daytime (10:00-22:00):
- Run: cd obsidian-yandex-sync && node reader.js check-tasks
- If there are urgent tasks (!!), alert me immediately
- If there are 5+ incomplete tasks, remind me gently
- Skip if it's late night (after 23:00) unless urgent
```

Now I'll check your tasks automatically during heartbeats!

---

### Part 4: Usage

#### From Obsidian
Just work normally! Files sync automatically when you save (5-second debounce).

Manual sync: Click cloud icon or Command Palette → "Sync entire vault"

#### From OpenClaw (me!)
During heartbeats, I'll check your tasks and remind you about important ones.

You can also ask me:
- "What are my tasks today?"
- "Search my vault for X"
- "Read my note from yesterday"
- "What urgent tasks do I have?"

---

## Troubleshooting

### Plugin won't load
- Check Obsidian console: **Ctrl+Shift+I** (or Cmd+Opt+I on Mac)
- Verify files are in correct location
- Try disabling/re-enabling plugin
- Check that `main.js` exists (you built it, right?)

### Sync fails (403 Forbidden)
- Verify credentials in plugin settings
- Check service account has `storage.editor` role
- Confirm bucket name is correct (case-sensitive!)
- Check bucket permissions (should be private, access via IAM)

### Can't read from OpenClaw
- Verify environment variables are set: `echo $YANDEX_S3_BUCKET`
- Source the .env file: `export $(cat .env | xargs)`
- Check credentials match what's in Yandex Cloud
- Test manually: `node reader.js list`

### Files not syncing
- Check auto-sync is enabled
- Look for errors in Obsidian console
- Check exclude patterns (Settings → Yandex Cloud Sync)
- Verify file isn't in `.obsidian/` or other excluded folder

### No tasks showing
- Check daily note format (must be `YYYY-MM-DD.md` or in `Daily/` folder)
- Verify checkbox format: `- [ ]` (space between brackets)
- Make sure file synced (check timestamp in Yandex console)

---

## Security Notes

🔒 **Keep credentials safe:**
- Never commit `.env` to git
- Don't share access keys
- Use IAM service account, not personal keys
- Consider rotating keys periodically

🔐 **Enable encryption at rest:**
In Yandex Object Storage bucket settings, enable encryption for extra security.

🛡️ **Firewall:**
No ports to open! Everything is outbound HTTPS to Yandex Cloud.

---

## Costs

Typical usage (100 MB vault, 1000 files, sync 20x/day):
- **Storage**: ~0.23 ₽/month
- **Requests**: ~0.18 ₽/month
- **Total**: ~**0.41 ₽/month** (~$0.005 USD)

Essentially free! 💸

---

## Next Steps

Once everything works:

1. **Set up heartbeat integration** (so I check your tasks automatically)
2. **Configure exclude patterns** (skip .obsidian, attachments, etc.)
3. **Test on mobile** (if using Obsidian mobile, plugin works there too!)
4. **Add priority tags** (`!! `, `#high`, etc.) for smart reminders

Enjoy seamless sync! 🚀
