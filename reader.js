#!/usr/bin/env node
import { S3Client, ListObjectsV2Command, GetObjectCommand } from '@aws-sdk/client-s3';
import fs from 'fs/promises';
import path from 'path';

// Load config from environment or .env file
const CONFIG = {
  endpoint: process.env.YANDEX_S3_ENDPOINT || 'https://storage.yandexcloud.net',
  bucket: process.env.YANDEX_S3_BUCKET || '',
  accessKeyId: process.env.YANDEX_S3_ACCESS_KEY || '',
  secretAccessKey: process.env.YANDEX_S3_SECRET_KEY || '',
  region: process.env.YANDEX_S3_REGION || 'ru-central1'
};

class ObsidianVaultReader {
  constructor(config) {
    if (!config.bucket || !config.accessKeyId || !config.secretAccessKey) {
      throw new Error('Missing Yandex Cloud credentials. Set environment variables or use .env file');
    }

    this.s3Client = new S3Client({
      endpoint: config.endpoint,
      region: config.region,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey
      }
    });
    
    this.bucket = config.bucket;
  }

  async listFiles(prefix = '') {
    const command = new ListObjectsV2Command({
      Bucket: this.bucket,
      Prefix: prefix
    });

    const response = await this.s3Client.send(command);
    return (response.Contents || []).map(obj => ({
      key: obj.Key,
      size: obj.Size,
      lastModified: obj.LastModified
    }));
  }

  async readFile(key) {
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: key
    });

    const response = await this.s3Client.send(command);
    const bodyContents = await response.Body.transformToString();
    return bodyContents;
  }

  async getTodaysDailyNote() {
    const today = new Date().toISOString().split('T')[0]; // YYYY-MM-DD
    
    // Try common daily note patterns
    const possiblePaths = [
      `${today}.md`,
      `Daily/${today}.md`,
      `Journal/${today}.md`,
      `daily/${today}.md`,
      `${today.replace(/-/g, '')}.md` // YYYYMMDD
    ];

    for (const path of possiblePaths) {
      try {
        const content = await this.readFile(path);
        return { path, content };
      } catch (error) {
        // File doesn't exist, try next pattern
      }
    }

    return null;
  }

  parseTasks(content, filePath = '') {
    const tasks = [];
    const lines = content.split('\n');

    lines.forEach((line, index) => {
      // Match markdown checkboxes: - [ ] or - [x]
      const match = line.match(/^[\s]*-\s\[([ xX])\]\s(.+)$/);
      if (match) {
        const completed = match[1].toLowerCase() === 'x';
        const text = match[2].trim();
        
        // Detect priority
        let priority = 'normal';
        if (text.includes('!!') || text.toLowerCase().includes('urgent')) {
          priority = 'urgent';
        } else if (text.includes('#high') || text.includes('important')) {
          priority = 'high';
        }

        tasks.push({
          text,
          completed,
          priority,
          line: index + 1,
          file: filePath
        });
      }
    });

    return tasks;
  }

  async checkTodaysTasks() {
    console.log('\n📋 Today\'s Tasks\n');
    
    const dailyNote = await this.getTodaysDailyNote();
    
    if (!dailyNote) {
      console.log('❌ No daily note found for today');
      console.log('Looked for: YYYY-MM-DD.md in root, Daily/, Journal/, daily/\n');
      return [];
    }

    console.log(`📄 Found: ${dailyNote.path}\n`);
    
    const tasks = this.parseTasks(dailyNote.content, dailyNote.path);
    
    if (tasks.length === 0) {
      console.log('✓ No tasks found in today\'s note\n');
      return [];
    }

    const incomplete = tasks.filter(t => !t.completed);
    const complete = tasks.filter(t => t.completed);
    
    console.log(`Total: ${tasks.length} | ✅ Complete: ${complete.length} | ⏳ Incomplete: ${incomplete.length}\n`);
    
    if (incomplete.length > 0) {
      // Sort by priority
      const urgent = incomplete.filter(t => t.priority === 'urgent');
      const high = incomplete.filter(t => t.priority === 'high');
      const normal = incomplete.filter(t => t.priority === 'normal');

      if (urgent.length > 0) {
        console.log('🔥 URGENT Tasks:\n');
        urgent.forEach((task, i) => {
          console.log(`${i + 1}. ${task.text}`);
        });
        console.log('');
      }

      if (high.length > 0) {
        console.log('⚡ High Priority Tasks:\n');
        high.forEach((task, i) => {
          console.log(`${i + 1}. ${task.text}`);
        });
        console.log('');
      }

      if (normal.length > 0) {
        console.log('⏳ Regular Tasks:\n');
        normal.forEach((task, i) => {
          console.log(`${i + 1}. ${task.text}`);
        });
        console.log('');
      }
    }

    return tasks;
  }

  async searchVault(query) {
    console.log(`\n🔍 Searching for: "${query}"\n`);
    
    const files = await this.listFiles();
    const mdFiles = files.filter(f => f.key.endsWith('.md'));
    
    const results = [];

    for (const file of mdFiles) {
      try {
        const content = await this.readFile(file.key);
        const lines = content.split('\n');
        
        lines.forEach((line, index) => {
          if (line.toLowerCase().includes(query.toLowerCase())) {
            results.push({
              file: file.key,
              line: index + 1,
              text: line.trim()
            });
          }
        });
      } catch (error) {
        // Skip files that can't be read
      }
    }

    if (results.length === 0) {
      console.log('No results found\n');
      return [];
    }

    console.log(`Found ${results.length} matches:\n`);
    results.forEach(result => {
      console.log(`📄 ${result.file}:${result.line}`);
      console.log(`   ${result.text}\n`);
    });

    return results;
  }
}

// CLI
const command = process.argv[2];
const arg = process.argv[3];

async function main() {
  try {
    const reader = new ObsidianVaultReader(CONFIG);

    switch (command) {
      case 'check-tasks':
        await reader.checkTodaysTasks();
        break;

      case 'list':
        const files = await reader.listFiles(arg || '');
        console.log('\n📁 Vault Files:\n');
        files.forEach(f => {
          console.log(`${f.key} (${(f.size / 1024).toFixed(2)} KB)`);
        });
        console.log(`\nTotal: ${files.length} files\n`);
        break;

      case 'read':
        if (!arg) {
          console.error('Usage: node reader.js read <file-path>');
          process.exit(1);
        }
        const content = await reader.readFile(arg);
        console.log(`\n📄 ${arg}\n`);
        console.log(content);
        break;

      case 'search':
        if (!arg) {
          console.error('Usage: node reader.js search <query>');
          process.exit(1);
        }
        await reader.searchVault(arg);
        break;

      default:
        console.log(`
Obsidian Vault Reader - Read from Yandex Object Storage

Usage:
  node reader.js check-tasks              Check today's tasks
  node reader.js list [prefix]            List all files (optional prefix)
  node reader.js read <file-path>         Read a specific file
  node reader.js search <query>           Search vault for text

Examples:
  node reader.js check-tasks
  node reader.js list Daily/
  node reader.js read "2024-01-15.md"
  node reader.js search "important meeting"

Environment Variables:
  YANDEX_S3_ENDPOINT       Yandex Object Storage endpoint
  YANDEX_S3_BUCKET         Bucket name
  YANDEX_S3_ACCESS_KEY     Access key ID
  YANDEX_S3_SECRET_KEY     Secret access key
  YANDEX_S3_REGION         Region (default: ru-central1)
        `);
    }
  } catch (error) {
    console.error('Error:', error.message);
    process.exit(1);
  }
}

main();

// Export for use as module
export { ObsidianVaultReader, CONFIG };
