. $PSScriptRoot\common.ps1
try { Set-DisplayResolution -Width 1600 -Height 900 -Force -ErrorAction Stop } catch { Say "resolution stays: $_" }
choco install ffmpeg -y --no-progress | Select-Object -Last 2
pnpm --filter '@studium-autopilot/desktop' run build -- --web; Check 'build' ($LASTEXITCODE -eq 0)
node -e "require(require.resolve('esbuild',{paths:['apps/desktop']})).buildSync({entryPoints:['probe/uni.ts'],bundle:true,platform:'node',format:'cjs',outfile:'out-uni.cjs'})"; Check 'the invented university' ($LASTEXITCODE -eq 0)
node probe/tap.mjs 2>&1 | Tee-Object out\tap.txt; Check 'one click, one login' ($LASTEXITCODE -eq 0); Done
