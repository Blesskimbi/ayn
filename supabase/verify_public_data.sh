#!/usr/bin/env bash
# Check what the live site exposes to an anonymous visitor.
#
#   bash supabase/verify_public_data.sh
#
# Reads the project URL and the publishable (anon) key from app/.env.local —
# the same pair the browser already ships, so this sees exactly what a visitor
# sees, through RLS, with no elevated access. Nothing is written and no key is
# printed.
#
# Written to check the demo-content cleanup
# (supabase/migrations/20261210120000_remove_demo_content.sql), but it is
# worth re-running after any change to published content.
set -u

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
env_file="$root/app/.env.local"

if [[ ! -f "$env_file" ]]; then
  echo "No app/.env.local — copy app/.env.example and fill in the anon key." >&2
  exit 1
fi

URL=$(grep '^VITE_SUPABASE_URL=' "$env_file" | cut -d= -f2- | tr -d '\r')
KEY=$(grep '^VITE_SUPABASE_ANON_KEY=' "$env_file" | cut -d= -f2- | tr -d '\r')

if [[ -z "$URL" || -z "$KEY" ]]; then
  echo "VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY missing from app/.env.local" >&2
  exit 1
fi

count() {
  curl -s -I "$URL/rest/v1/$1" \
    -H "apikey: $KEY" -H "Prefer: count=exact" -H "Range: 0-0" \
  | grep -i '^content-range' | tr -d '\r' | sed 's/.*\///'
}

names() {
  curl -s "$URL/rest/v1/$1" -H "apikey: $KEY"
}

echo "Public data at $(date -u +%Y-%m-%dT%H:%MZ)"
echo "project: ${URL#https://}"
echo
printf '%-36s %s\n' 'volunteer_directory (ambassadors)' "$(count 'volunteer_directory?select=id')"
printf '%-36s %s\n' 'member_directory'                  "$(count 'member_directory?select=id')"
printf '%-36s %s\n' 'testimonials (published only)'     "$(count 'testimonials?select=id')"
printf '%-36s %s\n' 'posts (published only)'            "$(count 'posts?select=id')"
printf '%-36s %s\n' 'events (published only)'           "$(count 'events?select=id')"
printf '%-36s %s\n' 'leadership (published only)'       "$(count 'leadership?select=id')"

echo
echo 'Names visible in the public ambassador directory:'
names 'volunteer_directory?select=full_name&order=full_name' \
  | tr ',' '\n' | grep -o '"full_name":"[^"]*"' | sed 's/.*:"/  - /; s/"$//' \
  || echo '  (none)'

echo
echo 'Fixture residue anywhere the public API can reach:'
fixtures=$(names 'volunteer_directory?select=full_name&full_name=in.(Amara%20Diallo,Kwame%20Mensah,Ngozi%20Okafor,Thandiwe%20Banda,Chidi%20Nwosu,Yusuf%20Kamara)')
if [[ "$fixtures" == "[]" ]]; then
  echo '  none — the seeded identities are gone from the public API'
else
  echo "  STILL PRESENT: $fixtures"
fi

echo
echo 'Reminder: the three seeded testimonials should be UNPUBLISHED, not deleted.'
echo 'A published count of 0 is expected while AYN confirms whether they are genuine;'
echo 'the rows themselves must still exist (check in the admin console).'
