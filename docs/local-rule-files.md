# 개인별 ondal-role 파일 관리와 main 동기화

`ondal-role`로 시작하는 파일은 Cline의 개인별 지침이며 모든 디렉터리에서 로컬로 관리한다. 루트 `.gitignore`의 `ondal-role*` 규칙을 사용하고 Git에는 추적하지 않는다. `.env`, `.env.*`, `!.env.example`과 기존 제외 규칙을 유지한다. 다른 공통 명세서·CLAUDE·서비스 코드는 이 제외 대상이 아니다.

## 팀장 반영 순서

1. `.gitignore`에 `ondal-role*`를 추가하고 기존 추적 파일을 `git rm --cached -- <파일>`로 제외한다. 이 명령은 실행한 컴퓨터의 로컬 파일을 남긴다.
2. `.gitignore`, 이 안내서, `ondal-role*`의 추적 해제만 검토해 전용 정리 브랜치의 커밋/PR로 main에 반영한다. 이번 요청의 커밋·푸시·원격 변경은 팀장 확인 후 수행한다. 동료의 브랜치는 변경하지 않는다.
3. main 반영 완료를 알린 뒤 각자 아래 절차를 수행한다. 기존 커밋에서 파일을 지우거나 이력을 재작성하지 않는다.

**주의:** 동료가 추적 해제 커밋을 병합할 때는 자신의 기존 추적 파일이 작업 폴더에서 삭제될 수 있다. 수정하지 않은 개인 파일도 반드시 병합 전에 별도 백업한다. 옛 브랜치로 전환하면 다시 추적되는 파일이 덮일 수 있으므로 브랜치 전환 전에도 백업한다. `.gitignore`만으로 이미 추적된 파일을 보호할 수 없다.

## 각 팀원: main 반영 후 본인 브랜치에서 실행

다음은 macOS/Linux 또는 호환 셸과 Python 3 기준이다. 단계별로 실행하고 실패하면 다음 단계로 넘어가지 않는다. 다른 팀원의 브랜치를 체크아웃하거나 푸시하지 않는다.

### 1. 현재 작업과 개인 파일 백업

```bash
cd "$(git rev-parse --show-toplevel)"
git branch --show-current
git status
export ONDAL_ROLE_BACKUP="$(mktemp -d "$HOME/ondal-role-backup.XXXXXX")"
python3 - <<'PY'
from pathlib import Path
import os, shutil, hashlib, json
root = Path.cwd()
backup = Path(os.environ['ONDAL_ROLE_BACKUP'])
entries = []
for folder, dirs, names in os.walk(root):
    dirs[:] = [name for name in dirs if name != '.git']
    for name in names:
        if not name.startswith('ondal-role'):
            continue
        source = Path(folder) / name
        if source.is_symlink():
            raise SystemExit('심볼릭 링크 개인 지침은 별도 백업 확인 후 진행하세요: ' + str(source))
        rel = source.relative_to(root)
        target = backup / 'files' / rel
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(source, target)
        entries.append({'path': str(rel), 'sha256': hashlib.sha256(source.read_bytes()).hexdigest()})
(backup / 'manifest.json').write_text(json.dumps(entries, ensure_ascii=False, indent=2))
print('백업 경로:', backup)
print('백업 파일:', [entry['path'] for entry in entries])
PY
```

백업 파일 목록을 확인하고 경로를 보관한다. 셸을 다시 열었다면 `ONDAL_ROLE_BACKUP`을 실제 백업 경로로 다시 지정한다. 백업은 저장소 밖에 있으므로 이 PR에 포함하지 않는다.

### 2. 미커밋 개발 작업 보관

아래 stash는 로컬에만 저장한다. 기존 stash가 있어도 이번에 새로 생성한 항목만 나중에 적용한다. `-u`는 일반 미추적 파일도 보관하며, 이미 ignore된 `.env` 등은 포함하지 않는다. 추적된 개인 지침의 수정도 stash될 수 있으므로 1단계 외부 백업이 기준이다.

```bash
ONDAL_PREV_STASH="$(git rev-parse --verify -q refs/stash || true)"
git stash push -u -m "before ondal-role cleanup sync"
ONDAL_SYNC_STASH="$(git rev-parse --verify -q refs/stash || true)"
if [ "$ONDAL_SYNC_STASH" = "$ONDAL_PREV_STASH" ]; then
  ONDAL_SYNC_STASH=""
fi
printf '%s\n' "$ONDAL_SYNC_STASH" > "$ONDAL_ROLE_BACKUP/stash-oid.txt"
git status
```

### 3. 추적 해제 변경이 main에 있는지 확인하고 병합

```bash
git fetch origin
python3 - <<'PY'
from pathlib import Path
import subprocess
patterns = subprocess.check_output(['git', 'show', 'origin/main:.gitignore'], text=True).splitlines()
paths = subprocess.check_output(['git', 'ls-tree', '-rz', '--name-only', 'origin/main']).split(b'\0')
roles = [path.decode() for path in paths if path and Path(path.decode()).name.startswith('ondal-role')]
assert 'ondal-role*' in patterns and not roles, 'main의 개인 지침 추적 해제가 아직 반영되지 않았습니다. 여기서 중단하세요.'
PY
git merge origin/main
```

**병합 충돌이 생기면 여기서 멈춘다.** `git diff --name-only --diff-filter=U`로 충돌 목록을 확인한다. 소스·공통 명세서 충돌은 양쪽 변경을 비교해 담당자와 해결하며 일괄 `ours`/`theirs`로 덮지 않는다. `.gitignore` 충돌은 기존 규칙과 환경파일 보호 3줄, `ondal-role*`를 모두 유지한다.

`ondal-role*`의 수정/삭제 충돌에 한해서는 외부 백업이 있는지 확인하고 아래 '개인 파일 복원 및 검증'의 추적 해제를 적용할 수 있다. 개발 코드 충돌과 함께 자동 해결하지 않는다. 해결 후 병합 커밋이 필요하면 해당 팀원이 변경 내용을 검토해 직접 완료한다. 강제 푸시·reset --hard·git clean은 사용하지 않는다.

### 4. 보관한 개발 작업 적용

병합이 성공한 뒤에만 실행한다. `stash pop` 대신 `apply`로 백업을 남긴다.

```bash
ONDAL_SYNC_STASH="$(cat "$ONDAL_ROLE_BACKUP/stash-oid.txt")"
if [ -n "$ONDAL_SYNC_STASH" ]; then
  git stash apply "$ONDAL_SYNC_STASH"
fi
git status
```

충돌이 나면 적용을 반복하지 않는다. 소스 충돌은 검토해 해결한다. 개인 지침만 수정/삭제 충돌이라면 다음 단계에서 로컬 백업을 복원하고 해당 파일의 추적만 해제한다. 백업과 stash는 모든 검증이 끝날 때까지 유지한다.

### 5. 개인 파일 복원 및 검증

다음 스크립트는 파일명이 `ondal-role`로 시작하는 경로만 다룬다. `rm --cached -f`는 여기서 Git 인덱스의 해당 파일만 제거하며 로컬 파일을 삭제하지 않는다. 공통 코드·명세서는 추적 해제하지 않는다.

```bash
python3 - <<'PY'
from pathlib import Path
import os, subprocess, shutil, hashlib, json
root = Path.cwd()
backup = Path(os.environ['ONDAL_ROLE_BACKUP'])
entries = json.loads((backup / 'manifest.json').read_text())
tracked = subprocess.check_output(['git', 'ls-files', '-z']).split(b'\0')
roles = sorted({path.decode() for path in tracked if path and Path(path.decode()).name.startswith('ondal-role')})
if roles:
    subprocess.run(['git', 'rm', '--cached', '-f', '--', *roles], check=True)
for entry in entries:
    rel = Path(entry['path'])
    assert not rel.is_absolute() and '..' not in rel.parts and rel.name.startswith('ondal-role')
    source, target = backup / 'files' / rel, root / rel
    assert hashlib.sha256(source.read_bytes()).hexdigest() == entry['sha256']
    target.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(source, target)
    assert hashlib.sha256(target.read_bytes()).hexdigest() == entry['sha256']
    subprocess.run(['git', 'check-ignore', '--quiet', '--', str(rel)], check=True)
remaining = subprocess.check_output(['git', 'ls-files', '-z']).split(b'\0')
assert not [path for path in remaining if path and Path(path.decode()).name.startswith('ondal-role')]
patterns = (root / '.gitignore').read_text().splitlines()
assert all(rule in patterns for rule in ['.env', '.env.*', '!.env.example', 'ondal-role*'])
print('개인 파일 복원·해시 일치·추적 해제·ignore 규칙 검증 완료')
PY
git diff --name-only --diff-filter=U
git diff --cached --name-status
git status
```

충돌 목록이 비어 있는지, 자신의 개발 변경이 복원됐는지 확인한다. 개인 지침은 Cline이 사용하던 동일한 로컬 경로에 남고 Git 변경 목록에는 나타나지 않아야 한다. 원래 있던 개발 변경은 작업 상태에 남을 수 있다. 역할 파일을 다시 `git add -f`하지 않는다. 검증 전 백업/stash를 지우지 않고, 동일 stash를 두 번 적용하지 않는다.
