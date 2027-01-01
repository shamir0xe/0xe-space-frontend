#!/bin/bash
set -euo pipefail

repository='https://github.com/shamir0xe/0xe-space-frontend.git'
app_dir=$(pwd)
output_dir=$app_dir/output
release_dir=$output_dir/releases
release=$(date +"%Y%m%d-%H%M%S")
new_release_dir=$release_dir/$release

echo 'Cloning repository'
[ -d "$release_dir" ] || mkdir -p "$release_dir"
git clone --depth 1 "$repository" "$new_release_dir" --recursive

echo 'Linking NodeModules'
rm -rf "$new_release_dir"/node_modules
ln -nfs "$app_dir"/node_modules "$new_release_dir"/node_modules

# Optional: without it the build uses the same-origin default /api/v1.
if [ -f "$app_dir"/.env ]; then
  echo 'Linking env'
  ln -nfs "$app_dir"/.env "$new_release_dir"/.env
fi

echo 'Installing dependencies'
cd "$new_release_dir"
npm install

echo 'Running npm build'
npm run build

# Switch only after a successful build, so a failed one never goes live.
echo 'Linking current release'
rm -f "$output_dir"/current
ln -nfs "$new_release_dir" "$output_dir"/current

# No sudo: the deploying user owns the nginx folder. Once per server:
#   sudo chown -R "$USER": /usr/share/nginx/0xespace.com
echo 'Copying the dist'
rsync -av "$output_dir"/current/dist/ /usr/share/nginx/0xespace.com/
