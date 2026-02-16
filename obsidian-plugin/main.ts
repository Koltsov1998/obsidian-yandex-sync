import { Plugin, TFile, Notice, PluginSettingTab, Setting, App, normalizePath } from 'obsidian';
import { S3Client, PutObjectCommand, ListObjectsV2Command, GetObjectCommand } from '@aws-sdk/client-s3';

interface YandexSyncSettings {
  endpoint: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  region: string;
  syncFolder: string;
  autoSync: boolean;
  debounceMs: number;
  excludePatterns: string[];
}

const DEFAULT_SETTINGS: YandexSyncSettings = {
  endpoint: 'https://storage.yandexcloud.net',
  bucket: '',
  accessKeyId: '',
  secretAccessKey: '',
  region: 'ru-central1',
  syncFolder: '',
  autoSync: true,
  debounceMs: 5000,
  excludePatterns: ['.obsidian', '.trash', '.git', 'node_modules']
};

export default class YandexSyncPlugin extends Plugin {
  settings: YandexSyncSettings;
  s3Client: S3Client | null = null;
  syncQueue: Set<string> = new Set();
  syncTimeout: NodeJS.Timeout | null = null;
  lastSync: Date | null = null;
  isSyncing: boolean = false;

  async onload() {
    await this.loadSettings();
    this.initializeS3Client();

    // Ribbon icon
    this.addRibbonIcon('cloud-upload', 'Sync to Yandex Cloud', async () => {
      await this.syncAllFiles();
      new Notice('Vault synced to Yandex Cloud');
    });

    // Commands
    this.addCommand({
      id: 'sync-all',
      name: 'Sync entire vault',
      callback: async () => {
        await this.syncAllFiles();
        new Notice('Full sync complete');
      }
    });

    this.addCommand({
      id: 'sync-current',
      name: 'Sync current file',
      callback: async () => {
        const file = this.app.workspace.getActiveFile();
        if (file) {
          await this.syncFile(file);
          new Notice(`Synced: ${file.name}`);
        }
      }
    });

    // Settings tab
    this.addSettingTab(new YandexSyncSettingTab(this.app, this));

    // Auto-sync on file modification
    if (this.settings.autoSync) {
      this.registerEvent(
        this.app.vault.on('modify', (file) => {
          if (file instanceof TFile) {
            this.queueSync(file);
          }
        })
      );

      this.registerEvent(
        this.app.vault.on('create', (file) => {
          if (file instanceof TFile) {
            this.queueSync(file);
          }
        })
      );
    }

    console.log('Yandex Cloud Sync plugin loaded');
  }

  onunload() {
    if (this.syncTimeout) {
      clearTimeout(this.syncTimeout);
    }
    console.log('Yandex Cloud Sync plugin unloaded');
  }

  async loadSettings() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }

  async saveSettings() {
    await this.saveData(this.settings);
    this.initializeS3Client();
  }

  initializeS3Client() {
    if (!this.settings.accessKeyId || !this.settings.secretAccessKey || !this.settings.bucket) {
      this.s3Client = null;
      return;
    }

    this.s3Client = new S3Client({
      endpoint: this.settings.endpoint,
      region: this.settings.region,
      credentials: {
        accessKeyId: this.settings.accessKeyId,
        secretAccessKey: this.settings.secretAccessKey
      }
    });
  }

  queueSync(file: TFile) {
    if (!this.shouldSyncFile(file)) return;

    this.syncQueue.add(file.path);

    if (this.syncTimeout) {
      clearTimeout(this.syncTimeout);
    }

    this.syncTimeout = setTimeout(() => {
      this.processSyncQueue();
    }, this.settings.debounceMs);
  }

  async processSyncQueue() {
    if (this.isSyncing || this.syncQueue.size === 0) return;

    this.isSyncing = true;
    const files = Array.from(this.syncQueue);
    this.syncQueue.clear();

    try {
      for (const filePath of files) {
        const file = this.app.vault.getAbstractFileByPath(filePath);
        if (file instanceof TFile) {
          await this.syncFile(file);
        }
      }
      this.lastSync = new Date();
    } catch (error) {
      console.error('Sync queue processing failed:', error);
      new Notice('Sync failed. Check console for details.');
    } finally {
      this.isSyncing = false;
    }
  }

  shouldSyncFile(file: TFile): boolean {
    // Check if file is in sync folder (if specified)
    if (this.settings.syncFolder) {
      if (!file.path.startsWith(this.settings.syncFolder)) {
        return false;
      }
    }

    // Check exclude patterns
    for (const pattern of this.settings.excludePatterns) {
      if (file.path.includes(pattern)) {
        return false;
      }
    }

    return true;
  }

  async syncFile(file: TFile): Promise<void> {
    if (!this.s3Client) {
      new Notice('Configure Yandex Cloud credentials first');
      return;
    }

    try {
      const content = await this.app.vault.readBinary(file);
      const key = file.path;

      const command = new PutObjectCommand({
        Bucket: this.settings.bucket,
        Key: key,
        Body: content,
        ContentType: this.getContentType(file.extension)
      });

      await this.s3Client.send(command);
      console.log(`Synced: ${file.path}`);
    } catch (error) {
      console.error(`Failed to sync ${file.path}:`, error);
      throw error;
    }
  }

  async syncAllFiles(): Promise<void> {
    if (!this.s3Client) {
      new Notice('Configure Yandex Cloud credentials first');
      return;
    }

    const files = this.app.vault.getMarkdownFiles();
    const totalFiles = files.filter(f => this.shouldSyncFile(f)).length;
    
    if (totalFiles === 0) {
      new Notice('No files to sync');
      return;
    }

    new Notice(`Syncing ${totalFiles} files...`);
    
    let synced = 0;
    this.isSyncing = true;

    try {
      for (const file of files) {
        if (!this.shouldSyncFile(file)) continue;
        
        await this.syncFile(file);
        synced++;
        
        if (synced % 10 === 0) {
          new Notice(`Synced ${synced}/${totalFiles} files...`);
        }
      }

      this.lastSync = new Date();
      new Notice(`✓ Synced ${synced} files to Yandex Cloud`);
    } catch (error) {
      new Notice(`Sync failed after ${synced} files`);
      console.error('Full sync failed:', error);
    } finally {
      this.isSyncing = false;
    }
  }

  getContentType(extension: string): string {
    const types: Record<string, string> = {
      'md': 'text/markdown',
      'txt': 'text/plain',
      'json': 'application/json',
      'pdf': 'application/pdf',
      'png': 'image/png',
      'jpg': 'image/jpeg',
      'jpeg': 'image/jpeg'
    };
    return types[extension] || 'application/octet-stream';
  }
}

class YandexSyncSettingTab extends PluginSettingTab {
  plugin: YandexSyncPlugin;

  constructor(app: App, plugin: YandexSyncPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    containerEl.createEl('h2', { text: 'Yandex Cloud Sync Settings' });

    containerEl.createEl('p', {
      text: 'Sync your vault to Yandex Object Storage (S3-compatible)',
      cls: 'setting-item-description'
    });

    // Credentials section
    containerEl.createEl('h3', { text: 'Credentials' });

    new Setting(containerEl)
      .setName('Endpoint')
      .setDesc('Yandex Object Storage endpoint')
      .addText(text => text
        .setPlaceholder('https://storage.yandexcloud.net')
        .setValue(this.plugin.settings.endpoint)
        .onChange(async (value) => {
          this.plugin.settings.endpoint = value;
          await this.plugin.saveSettings();
        }));

    new Setting(containerEl)
      .setName('Bucket name')
      .setDesc('Your Yandex Object Storage bucket')
      .addText(text => text
        .setPlaceholder('obsidian-vault-yourname')
        .setValue(this.plugin.settings.bucket)
        .onChange(async (value) => {
          this.plugin.settings.bucket = value;
          await this.plugin.saveSettings();
        }));

    new Setting(containerEl)
      .setName('Access Key ID')
      .setDesc('From Yandex Cloud service account')
      .addText(text => {
        text.inputEl.type = 'password';
        text
          .setPlaceholder('YCAJExxxxxxxxx')
          .setValue(this.plugin.settings.accessKeyId)
          .onChange(async (value) => {
            this.plugin.settings.accessKeyId = value;
            await this.plugin.saveSettings();
          });
      });

    new Setting(containerEl)
      .setName('Secret Access Key')
      .setDesc('From Yandex Cloud service account')
      .addText(text => {
        text.inputEl.type = 'password';
        text
          .setPlaceholder('YCxxxxxxxxxxxxxxxxx')
          .setValue(this.plugin.settings.secretAccessKey)
          .onChange(async (value) => {
            this.plugin.settings.secretAccessKey = value;
            await this.plugin.saveSettings();
          });
      });

    new Setting(containerEl)
      .setName('Region')
      .setDesc('Yandex Cloud region')
      .addText(text => text
        .setPlaceholder('ru-central1')
        .setValue(this.plugin.settings.region)
        .onChange(async (value) => {
          this.plugin.settings.region = value;
          await this.plugin.saveSettings();
        }));

    // Sync options
    containerEl.createEl('h3', { text: 'Sync Options' });

    new Setting(containerEl)
      .setName('Auto-sync')
      .setDesc('Automatically sync files when modified')
      .addToggle(toggle => toggle
        .setValue(this.plugin.settings.autoSync)
        .onChange(async (value) => {
          this.plugin.settings.autoSync = value;
          await this.plugin.saveSettings();
        }));

    new Setting(containerEl)
      .setName('Sync folder')
      .setDesc('Only sync this folder (leave empty for entire vault)')
      .addText(text => text
        .setPlaceholder('Daily/ or leave empty')
        .setValue(this.plugin.settings.syncFolder)
        .onChange(async (value) => {
          this.plugin.settings.syncFolder = value;
          await this.plugin.saveSettings();
        }));

    new Setting(containerEl)
      .setName('Debounce delay (ms)')
      .setDesc('Wait time after last change before syncing')
      .addText(text => text
        .setPlaceholder('5000')
        .setValue(String(this.plugin.settings.debounceMs))
        .onChange(async (value) => {
          const num = parseInt(value);
          if (!isNaN(num) && num > 0) {
            this.plugin.settings.debounceMs = num;
            await this.plugin.saveSettings();
          }
        }));

    new Setting(containerEl)
      .setName('Exclude patterns')
      .setDesc('Comma-separated patterns to exclude')
      .addTextArea(text => text
        .setPlaceholder('.obsidian, .trash, .git')
        .setValue(this.plugin.settings.excludePatterns.join(', '))
        .onChange(async (value) => {
          this.plugin.settings.excludePatterns = value
            .split(',')
            .map(s => s.trim())
            .filter(s => s.length > 0);
          await this.plugin.saveSettings();
        }));

    // Status
    if (this.plugin.lastSync) {
      containerEl.createEl('p', {
        text: `Last synced: ${this.plugin.lastSync.toLocaleString()}`,
        cls: 'setting-item-description'
      });
    }

    if (!this.plugin.s3Client) {
      containerEl.createEl('p', {
        text: '⚠️ Configure credentials to enable sync',
        cls: 'setting-item-description'
      });
    }
  }
}
