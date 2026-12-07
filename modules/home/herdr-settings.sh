set -eu

settings="$1"
to_merge="$2"
jq="$3"

new="$settings.new"
trap 'rm -f "$new"' EXIT

mkdir -p "${settings%/*}"
if [ -f "$settings" ]; then
  "$jq" --indent 2 --slurpfile merge "$to_merge" '. * $merge[0]' "$settings" > "$new"
else
  "$jq" --indent 2 -n --slurpfile merge "$to_merge" '$merge[0]' > "$new"
fi
mv "$new" "$settings"
