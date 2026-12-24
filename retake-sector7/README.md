# RETAKE SECTOR 7

휴대폰으로 하는 탑다운 실내 전술 슈팅 게임 (HTML 한 장 + 모델·소리 파일).

## GitHub Pages로 올리기

1. GitHub에서 저장소 pixel-front 의 retake-sector7 폴더에 들어 있습니다.
2. 이 폴더 안의 파일을 **폴더 구조 그대로** 모두 올립니다.
   - `index.html`, `og.jpg`, `icon.png`, `soldier_male.json`, `hostage_f.json`, `snd/` 폴더(47개 파일), `lib/` 폴더(그래픽 라이브러리)
3. 저장소 Settings → Pages → Branch를 `main` / `(root)`로 두고 Save.
4. 1~2분 뒤 `https://moolpaas81-ui.github.io/pixel-front/retake-sector7/` 에서 실행됩니다.

## 카카오톡 미리보기

- `index.html` 안의 `og:image` 주소가 위 주소 기준으로 되어 있습니다.
  저장소 이름이나 계정이 다르면 `index.html` 위쪽의 `https://moolpaas81-ui.github.io/pixel-front/retake-sector7/` 를 실제 주소로 바꿔 주세요.
- 카톡은 미리보기를 한동안 저장해 둡니다. 그림을 바꾼 뒤 예전 그림이 나오면
  카카오 개발자 사이트의 「공유 디버거」에서 주소를 넣고 캐시를 지우면 됩니다.

## 주의

- 파일을 더블클릭해서 바로 열면(주소가 `file://`) 모델·소리를 못 불러와 기본 모형으로 나옵니다. 꼭 GitHub Pages 주소로 여세요.
- 그래픽 라이브러리(three.js r128, MIT 라이선스)는 `lib/` 폴더에 들어 있습니다. 외부 사이트에서 받아 오지 않습니다.
