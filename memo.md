➜  daily-health git:(main) ✗ # 1. Prebuild 실행 (네이티브 프로젝트 재생성)
npx expo prebuild --platform android --clean

# 2. 다시 빌드
pnpm expo run:android --variant release


npx expo prebuild --clean
pnpm expo run:android --variant release --device


adb logcat -t 200

adb logcat -s ReactNativeJS | grep -E 'GoogleOAuth|Supabase|Profile|CommunityFeed'


