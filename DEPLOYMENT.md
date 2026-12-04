# GradeForge Deployment Guide

## Prerequisites

- [flyctl CLI](https://fly.io/docs/hands-on/install-flyctl/) installed
- Fly.io account
- Docker (for local testing, optional)

## First-Time Deployment

### 1. Authenticate with Fly.io
```bash
flyctl auth login
```

### 2. Create the Fly app
```bash
flyctl apps create gradeforge
```

### 3. Create a persistent volume for data
```bash
flyctl volumes create data --size 10 --region ord
```

This creates a 10GB persistent volume to store analysis results and databases.

### 4. Set environment variables (if needed)
```bash
flyctl secrets set GRADEFORGE_ENV=production
```

### 5. Deploy
```bash
flyctl deploy
```

## Subsequent Deployments

Simply run:
```bash
flyctl deploy
```

## Monitoring

### View logs
```bash
flyctl logs
```

### Check app status
```bash
flyctl status
```

### View metrics
```bash
flyctl metrics
```

## Accessing the App

Once deployed, your app is available at:
- **URL**: `https://gradeforge.fly.dev`
- **Health Check**: `https://gradeforge.fly.dev/api/health`

## Scaling

To scale vertically (increase CPU/RAM):
```bash
flyctl scale vm --memory 1024
```

To scale horizontally (multiple instances):
```bash
flyctl scale count 2
```

## Configuration Notes

- **Data Directory**: `/app/data` - persisted via Fly volume mount
- **Port**: 8000 (internal)
- **Region**: ord (Chicago) - change in `fly.toml` if needed
- **Auto-scaling**: Enabled with auto_stop_machines and auto_start_machines

## Troubleshooting

### App not starting?
```bash
flyctl logs --follow
```

### Volume issues?
```bash
flyctl volumes list
flyctl volumes inspect <volume-id>
```

### Need to SSH into the app?
```bash
flyctl ssh console
```

## Rollback

To deploy a previous version:
```bash
flyctl releases list
flyctl releases rollback
```

## Maintenance

### Backup data
```bash
flyctl volumes list
# Download from /app/data via SFTP or similar
```

### Update dependencies
1. Update `requirements.txt`
2. Run `flyctl deploy`

## Security Notes

- HTTPS is enforced automatically
- Data is persisted on Fly's distributed storage
- Consider adding environment-based configuration for sensitive data
