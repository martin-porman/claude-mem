#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const https = require('https');
const { execSync } = require('child_process');

const GITHUB_API = 'https://api.github.com/repos/DeusData/codebase-memory-mcp/releases/latest';
const BIN_DIR = path.join(__dirname, '..', 'packages', 'cbm-bin');

function getPlatform() {
  const platform = process.platform;
  const arch = process.arch;

  const map = {
    'darwin-arm64': 'codebase-memory-mcp-darwin-arm64',
    'darwin-x64': 'codebase-memory-mcp-darwin-amd64',
    'linux-x64': 'codebase-memory-mcp-linux-amd64',
    'linux-arm64': 'codebase-memory-mcp-linux-arm64',
    'win32-x64': 'codebase-memory-mcp-windows-amd64',
  };

  const key = `${platform}-${arch}`;
  if (!map[key]) {
    console.error(`Unsupported platform: ${key}`);
    process.exit(1);
  }
  return map[key];
}

async function fetchURL(url) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { 'User-Agent': 'mem-platform' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        fetchURL(res.headers.location).then(resolve).catch(reject);
        return;
      }
      let data = '';
      res.on('data', (chunk) => data += chunk);
      res.on('end', () => resolve(data));
      res.on('error', reject);
    }).on('error', reject);
  });
}

async function main() {
  fs.mkdirSync(BIN_DIR, { recursive: true });

  const platform = getPlatform();
  const ext = process.platform === 'win32' ? '.zip' : '.tar.gz';

  console.log(`Fetching latest codebase-memory-mcp release...`);
  const releaseData = JSON.parse(await fetchURL(GITHUB_API));
  const version = releaseData.tag_name;
  const assetName = `${platform}${ext}`;
  const asset = releaseData.assets.find((a) => a.name === assetName);

  if (!asset) {
    console.error(`Asset not found: ${assetName}`);
    console.error('Available assets:', releaseData.assets.map((a) => a.name).join(', '));
    process.exit(1);
  }

  console.log(`Downloading ${asset.name} (${(asset.size / 1024 / 1024).toFixed(1)} MB)...`);
  const downloadPath = path.join(BIN_DIR, asset.name);

  await new Promise((resolve, reject) => {
    const file = fs.createWriteStream(downloadPath);
    https.get(asset.browser_download_url, (res) => {
      res.pipe(file);
      file.on('finish', () => { file.close(); resolve(); });
    }).on('error', (err) => {
      fs.unlinkSync(downloadPath);
      reject(err);
    });
  });

  console.log(`Extracting...`);
  const cwd = BIN_DIR;
  if (ext === '.tar.gz') {
    execSync(`tar xzf "${downloadPath}" -C "${cwd}"`, { stdio: 'inherit' });
  } else {
    execSync(`powershell -Command "Expand-Archive -Path '${downloadPath}' -DestinationPath '${cwd}'"`, { stdio: 'inherit' });
  }

  const binaryName = process.platform === 'win32' ? 'codebase-memory-mcp.exe' : 'codebase-memory-mcp';
  const binaryPath = path.join(BIN_DIR, binaryName);

  if (fs.existsSync(binaryPath)) {
    fs.chmodSync(binaryPath, 0o755);
    console.log(`codebase-memory-mcp v${version} installed at: ${binaryPath}`);
  } else {
    const files = fs.readdirSync(BIN_DIR);
    const extracted = files.find((f) => f.startsWith('codebase-memory-mcp') && !f.endsWith('.tar.gz') && !f.endsWith('.zip'));
    if (extracted) {
      const extractedPath = path.join(BIN_DIR, extracted);
      if (extracted.includes(path.sep + platform)) {
        fs.renameSync(extractedPath, binaryPath);
        fs.chmodSync(binaryPath, 0o755);
        console.log(`codebase-memory-mcp v${version} installed at: ${binaryPath}`);
      } else {
        console.log(`Extracted: ${extracted}`);
        console.log(`Binary may be inside the extracted directory. Check: ${BIN_DIR}`);
      }
    } else {
      console.error('Binary not found after extraction. Check extracted files in:', BIN_DIR);
    }
  }

  fs.unlinkSync(downloadPath);
}

main().catch((err) => {
  console.error('Failed to fetch codebase-memory-mcp:', err.message);
  process.exit(1);
});