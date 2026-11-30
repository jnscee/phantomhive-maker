# 팬텀하이브 백작 메이커

이 폴더는 편집기와 GitHub Pages가 함께 사용하는 게임 원본입니다. 이미지·음원은 저장소 루트의 `game-part-*.zip`에서 읽고, 편집기에서 교체한 파일은 `current/assets/`에 저장합니다.

## Windows에서 실행하기

저장소 전체를 ZIP으로 내려받아 풀고, VS Code에서 `game-part-1.zip`과 `current`가 함께 있는 폴더를 엽니다. Python 3이 설치된 상태에서 **터미널 → 새 터미널**을 열고 실행하세요.

```powershell
py current/build.py playable
py -m http.server 8000 --bind 127.0.0.1 --directory playable
```

[게임 시작 화면](http://127.0.0.1:8000/)을 여세요. 빌드는 새 폴더 또는 빈 폴더에 생성합니다.

[콘텐츠 편집기 사용법과 게시 방법](../tools/content-editor/README.md)

## 그림·음원 교체 후 검사

저장소 루트에서 실행합니다. 처음 한 번 편집기 의존성을 설치합니다.

```sh
npm ci --prefix tools/content-editor
node tools/content-editor/audit-assets.mjs
```

기본 출력에는 다시 살펴볼 파일의 경로와 바이트 수, 각 ZIP에서 빌드가 읽은 항목 수가 나옵니다. `--all`을 붙이면 파일별 근거와 압축 내부 목록을, `--json`을 붙이면 원본 위치와 판정 근거를 기계 판독 형식으로 볼 수 있습니다.

- `game`은 게임·미리보기의 경로 표기 또는 게임 데이터에서 계산한 경로입니다. 프롤로그는 전 대사를 재생해 중간 삽입과 선로딩도 검사합니다.
- `editor`는 편집기 참조나 전용 카탈로그 항목입니다. `picker-only`는 범용 이미지·음원 선택기에만 보이는 파일입니다. 그림을 교체한 뒤 이 목록과 이전 작업본을 대조하면 남겨 둘 원본을 구분할 수 있습니다.
- `dynamic-family`는 코드가 조합하는 경로 접두사와 일치하지만 개별 ID의 사용처가 확인되지 않은 파일입니다.
- `review`는 검사기가 용도를 확인하지 못한 파일입니다. 새 로더가 경로를 조합하는 방식을 추가했다면 해당 코드도 함께 확인합니다. 검사는 읽기 전용입니다.
- `required-before-override`는 같은 경로에 교체본이 있어도 빌드가 먼저 읽고 SHA-256을 검증하는 원본입니다. 매니페스트에 맞는 원본이나 확인된 참조 파일이 누락되면 종료 코드 1을 반환합니다.

### 2026-11-30 정리 내역

| 삭제한 파일 | 근거 | 저장소에서 제거한 바이트 | 배포 미디어에서 줄어든 바이트 |
| --- | --- | ---: | ---: |
| `current/assets/prologue/hillside.webp` | 언덕 대사가 반지 CG와 실루엣 연출로 바뀌었습니다. 프롤로그 재생·선로딩, 앨범 목록, 편집기의 전용 장면에서 사용하는 곳이 없어 옛 앨범 제목과 함께 제거했습니다. | 160,052 | 160,052 |
| `current/images.zip` | 이전 버전의 이미지 72개를 담은 별도 묶음입니다. 빌드·편집기·배포에서 읽는 곳이 없고, 묶음을 빼고 빌드해도 나머지 배포 에셋의 SHA-256이 모두 일치했습니다. | 1,641,863 | 0 |
| **합계** | | **1,801,915** | **160,052** |

`eye.webp`는 계약 장면에 한 대사 동안 표시됩니다. `royal-gates.webp`와 `london-pursuit.webp`는 편집기의 엔딩 CG 목록에 남아 있습니다. 구버전 세이브의 추적 엔딩 키는 현재 표지인 `vowNoTitle.webp`로 이어집니다. 공유 ZIP 8개의 매니페스트 원본 228개(교체본이 덮는 원본 17개 포함)와 복구용 코드·페이지 19개도 보존했습니다. PR #41에서 이미 제거한 파일은 이번 절약량에서 제외했습니다.

[정리 전 원본과 구버전 이미지 ZIP](https://github.com/jnscee/phantomhive-maker/tree/15c5cab5ae401c7e00c7e84e889d5ec7ec4dd4da/current) · [이전 리소스 정리 PR #41](https://github.com/jnscee/phantomhive-maker/pull/41)
