$env:NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321"
$env:NEXT_PUBLIC_SUPABASE_ANON_KEY = "local-verification-anon"
$env:SUPABASE_SERVICE_ROLE_KEY = "local-verification-service"
npm.cmd run start -- -p 3122
