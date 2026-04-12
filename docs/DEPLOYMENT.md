# Deployment Guide

## Overview

This guide covers deploying Ollama Wrangler in various environments, from local installations to enterprise deployments.

## Deployment Types

### 1. Standalone Desktop Application

#### Pre-built Binaries (Recommended)

**Download Locations**:

- [GitHub Releases](https://github.com/sanchez314c/ollama-wrangler/releases)
- Direct download links for each platform

**Installation by Platform**:

**macOS**:

```bash
# Download DMG
curl -L -o Ollama-Wrangler.dmg "https://github.com/sanchez314c/ollama-wrangler/releases/latest/download/Ollama-Wrangler.dmg"

# Mount and install
hdiutil attach Ollama-Wrangler.dmg
cp -R "/Volumes/Ollama Wrangler/Ollama Wrangler.app" /Applications/
hdiutil detach "/Volumes/Ollama Wrangler"
```

**Windows**:

```powershell
# Download installer
Invoke-WebRequest -Uri "https://github.com/sanchez314c/ollama-wrangler/releases/latest/download/Ollama-Wrangler-Setup.exe" -OutFile "Ollama-Wrangler-Setup.exe"

# Run installer
.\Ollama-Wrangler-Setup.exe
```

**Linux**:

```bash
# Download AppImage
wget -O Ollama-Wrangler.AppImage "https://github.com/sanchez314c/ollama-wrangler/releases/latest/download/Ollama-Wrangler.AppImage"

# Make executable and run
chmod +x Ollama-Wrangler.AppImage
./Ollama-Wrangler.AppImage
```

#### Package Manager Installation

**Homebrew (macOS)**:

```bash
# Install via Homebrew (if available)
brew install --cask ollama-wrangler
```

**Snap (Linux)**:

```bash
# Install via Snap
sudo snap install ollama-wrangler
```

**APT (Debian/Ubuntu)**:

```bash
# Add repository (if available)
sudo add-apt-repository ppa:sanchez314c/ppa
sudo apt update
sudo apt install ollama-wrangler
```

### 2. Portable Deployment

#### USB/External Drive Deployment

```bash
# Create portable directory
mkdir /Volumes/USB/OllamaWrangler
cd /Volumes/USB/OllamaWrangler

# Extract portable version
unzip Ollama-Wrangler-portable.zip

# Create configuration
mkdir -p config models logs

# Run with custom config
./Ollama\ Wrangler.exe --config-dir ./config
```

#### Network Share Deployment

```bash
# Share on network (macOS)
sudo sharing -a -e "Ollama Wrangler" /path/to/Ollama\ Wrangler.app

# Access from other machines
# Connect to: smb://hostname/Ollama Wrangler
```

### 3. Enterprise Deployment

#### Silent Installation

**Windows (MSI)**:

```bash
# Silent install
msiexec /i "Ollama Wrangler.msi" /quiet /norestart

# Custom install directory
msiexec /i "Ollama Wrangler.msi" /quiet INSTALLDIR="C:\CompanyApps\Ollama Wrangler"

# Log installation
msiexec /i "Ollama Wrangler.msi" /quiet /l*v "C:\Logs\OllamaWrangler.log"
```

**macOS (PKG)**:

```bash
# Silent install
sudo installer -pkg "Ollama Wrangler.pkg" -target / -applyChoiceChangesXML choices.xml

# Custom install location
sudo installer -pkg "Ollama Wrangler.pkg" -target /Volumes/CompanyDrive
```

**Linux (DEB/RPM)**:

```bash
# Debian/Ubuntu
sudo dpkg -i ollama-wrangler.deb --force-depends

# RedHat/CentOS
sudo rpm -i ollama-wrangler.rpm

# Silent with preseed
echo "ollama-wrangler ollama-wrangler/select" | sudo debconf-set-selections
sudo DEBIAN_FRONTEND=noninteractive dpkg -i ollama-wrangler.deb
```

#### Mass Deployment Tools

**PDQ Deploy** (Windows):

```powershell
# Deploy to multiple machines
$computers = @("PC1", "PC2", "PC3")
foreach ($pc in $computers) {
    Copy-Item "Ollama Wrangler.msi" "\\$pc\C$\Temp\"
    Invoke-Command -ComputerName $pc -ScriptBlock {
        Start-Process "msiexec.exe" -ArgumentList "/i C:\Temp\Ollama Wrangler.msi /quiet"
    }
}
```

**Ansible** (Linux):

```yaml
# playbook.yml
- hosts: all
  become: yes
  tasks:
    - name: Copy AppImage
      copy:
        src: files/Ollama-Wrangler.AppImage
        dest: /opt/ollama-wrangler/
        mode: '0755'

    - name: Create desktop entry
      copy:
        src: files/ollama-wrangler.desktop
        dest: /usr/share/applications/
```

### 4. Container Deployment

#### Docker Deployment

```dockerfile
# Dockerfile
FROM node:18-slim

# Install dependencies
RUN apt-get update && apt-get install -y \
    python3 python3-pip \
    build-essential

# Install app
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production

COPY . .

# Create user
RUN useradd -m -u 1000 appuser
USER appuser

# Expose Ollama port (Ollama Wrangler does not expose its own port)
EXPOSE 11434

# Run application
CMD ["npm", "start"]
```

> Note: Ollama Wrangler is a desktop GUI app. Running it headless in Docker/Kubernetes requires a virtual framebuffer (Xvfb) or display forwarding and is not a supported deployment scenario. These examples are provided for reference only.

```yaml
# docker-compose.yml (headless/CI reference only)
version: '3.8'
services:
  ollama-wrangler:
    build: .
    volumes:
      - ./models:/home/appuser/.ollama-wrangler/models
    environment:
      - NODE_ENV=production
      - DISPLAY=:99
```

#### Kubernetes Deployment

```yaml
# k8s-deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: ollama-wrangler
spec:
  replicas: 1
  selector:
    matchLabels:
      app: ollama-wrangler
  template:
    metadata:
      labels:
        app: ollama-wrangler
    spec:
      containers:
        - name: ollama-wrangler
          image: sanchez314c/ollama-wrangler:latest
          ports:
            - containerPort: 11434
          volumeMounts:
            - name: models
              mountPath: /home/user/.ollama-wrangler/models
      volumes:
        - name: models
          persistentVolumeClaim:
            claimName: ollama-models
```

## Configuration Management

### Environment Variables

```bash
# Production configuration
export NODE_ENV=production
export OLLAMA_MODELS=/shared/models
export OLLAMA_HOST=http://localhost:11434
# Config is managed by electron-store

# Security settings
# GPU is managed by Ollama, not Ollama Wrangler
export LLAMA_DISABLE_TELEMETRY=1
```

### Configuration Files

#### System-wide Config (Linux)

```bash
# electron-store configuration is persisted per user, not via a config.json in /etc/.
# Settings are stored by electron-store at:
#   macOS:   ~/Library/Application Support/ollama-wrangler/
#   Linux:   ~/.config/ollama-wrangler/
#   Windows: %APPDATA%\ollama-wrangler\
#
# Available keys: modelsDir, llamaCppPath, defaultQuant, ollamaHost, deleteAfterInstall
# Set at runtime via the app Settings panel or via the update-config IPC channel.
```

## Security Considerations

### Code Signing

```bash
# Verify signature (macOS)
codesign -dv --verbose=4 /Applications/Ollama\ Wrangler.app

# Verify signature (Windows)
signtool verify /v /C/Llama\ Wrangler/Ollama\ Wrangler.exe

# GPG verification (Linux)
gpg --verify ollama-wrangler.deb.asc ollama-wrangler.deb
```

### Sandboxing

#### macOS App Sandbox

```xml
<!-- entitlements.mac.plist -->
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>com.apple.security.app-sandbox</key>
    <true/>
    <key>com.apple.security.files.user-selected.read-write</key>
    <true/>
</dict>
</plist>
```

#### Windows AppLocker

```xml
<!-- AppLocker rule -->
<AppLockerPolicy Version="1">
    <RuleCollection Type="Publisher">
        <FilePathRule Name="Ollama Wrangler" Id="GUID" Description="Allow Ollama Wrangler" UserOrGroupSid="S-1-1-0" Action="Allow">
            <Conditions>
                <FilePathCondition Path="%PROGRAMFILES%\Ollama Wrangler\*" />
            </Conditions>
        </FilePathRule>
    </RuleCollection>
</AppLockerPolicy>
```

## Monitoring and Updates

### Update Configuration

```json
{
  "autoUpdate": {
    "enabled": true,
    "channel": "stable",
    "checkInterval": 86400,
    "allowPrerelease": false
  },
  "updateServer": "https://api.sanchez314c.github.io/ollama-wrangler/updates"
}
```

### Telemetry

```json
{
  "telemetry": {
    "enabled": false,
    "endpoint": "https://telemetry.sanchez314c.github.io/ollama-wrangler",
    "data": {
      "version": true,
      "platform": true,
      "usage": false,
      "errors": true
    }
  }
}
```

### Logging Configuration

```json
{
  "logging": {
    "level": "info",
    "file": "/var/log/ollama-wrangler/app.log",
    "maxSize": "10MB",
    "rotate": true,
    "remote": {
      "enabled": false,
      "endpoint": "https://logs.sanchez314c.github.io/ollama-wrangler"
    }
  }
}
```

## Performance Optimization

### Resource Limits

```json
{
  "resources": {
    "maxMemory": "4GB",
    "maxCPU": "80%",
    "maxConcurrentDownloads": 2,
    "cacheSize": "1GB"
  }
}
```

### Network Configuration

```json
{
  "network": {
    "timeout": 30000,
    "retries": 3,
    "proxy": {
      "enabled": false,
      "host": "",
      "port": 0
    },
    "bandwidthLimit": "0"
  }
}
```

## Backup and Recovery

### Data Backup Strategy

```bash
# Backup user data
tar -czf ollama-wrangler-backup-$(date +%Y%m%d).tar.gz \
  ~/.ollama-wrangler/models \
  ~/.ollama-wrangler/config.json

# Automated backup script
#!/bin/bash
BACKUP_DIR="/backups/ollama-wrangler"
DATE=$(date +%Y%m%d_%H%M%S)

mkdir -p "$BACKUP_DIR"
tar -czf "$BACKUP_DIR/backup_$DATE.tar.gz" \
  ~/.ollama-wrangler

# Keep only last 7 backups
ls -t "$BACKUP_DIR" | tail -n +8 | xargs -I {} rm "$BACKUP_DIR/{}"
```

### Disaster Recovery

```bash
# Recovery script
#!/bin/bash
# Restore from backup

BACKUP_FILE=$1
RESTORE_DIR=$2

if [ -z "$BACKUP_FILE" ] || [ -z "$RESTORE_DIR" ]; then
    echo "Usage: $0 <backup_file> <restore_directory>"
    exit 1
fi

mkdir -p "$RESTORE_DIR"
tar -xzf "$BACKUP_FILE" -C "$RESTORE_DIR"

echo "Restored Ollama Wrangler data to $RESTORE_DIR"
```

## Troubleshooting Deployment

### Common Issues

#### Permission Errors

```bash
# macOS
sudo chown -R $(whoami) /Applications/Ollama\ Wrangler.app

# Linux
sudo chown -R $USER:$USER /opt/ollama-wrangler
sudo chmod +x /opt/ollama-wrangler/Llama\ Wrangler
```

#### Port Conflicts

```bash
# Check port usage
ollama ps  # Ollama uses port 11434
lsof -i :11434

# Change port
export OLLAMA_HOST=http://localhost:11434
```

#### Dependency Issues

```bash
# Check system libraries
ldd /opt/ollama-wrangler/Llama\ Wrangler
otool -L /Applications/Ollama\ Wrangler.app/Contents/MacOS/Llama\ Wrangler

# Install missing dependencies
sudo apt-get install -y missing-library-name
```

### Health Checks

#### Application Health

```bash
# Check if running
pgrep -f "Ollama Wrangler" > /dev/null
echo $?

# Check server status
curl -s http://localhost:11434/api/tags  # Ollama health check

# Check logs
tail -f ~/.ollama-wrangler/logs/app.log
```

---

_This deployment guide covers various scenarios from individual user installations to enterprise-wide deployments._
