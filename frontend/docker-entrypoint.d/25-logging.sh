#!/bin/sh
set -eu

log_file="/var/log/my_mood/app.log"
log_to_file="${LOG_TO_FILE:-false}"
log_level="${LOG_LEVEL:-info}"

if [ "$log_to_file" = "true" ]; then
    access_log="access_log $log_file unified;"
    if [ "$log_level" = "debug" ]; then
        error_log="error_log $log_file debug;"
    else
        error_log="error_log $log_file warn;"
    fi
else
    access_log="access_log off;"
    error_log="error_log /dev/null warn;"
fi

cat > /etc/nginx/conf.d/00-logging.conf <<EOF
log_format unified '\$time_iso8601 INFO frontend \$remote_addr "\$request" \$status \$body_bytes_sent \$request_time';
$access_log
$error_log
EOF
