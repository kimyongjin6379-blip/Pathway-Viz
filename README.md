# Pathway Viz

신사업1팀 보유 46개 균주의 KEGG 대사 pathway 시각화 · 비교 도구.

원 데이터: `신사업1팀 균주 리스트 (2024 ver.).xlsx` (GCF assembly accession 기준)

## 화면 구성

- **왼쪽 사이드바**: Strain A · Strain B 드롭다운, 선택한 균주의 메타 (vendor, medium, peptone 양성 목록), KO annotation source 배지
- **상단 바**: 시각화할 KEGG pathway 선택 (8개 카테고리, 52개 pathway 큐레이팅 — 중심대사, 아미노산, 보조인자, 2차 대사 등)
- **메인**: KEGG가 그려둔 원래 좌표로 렌더링한 pathway 그래프 (Cytoscape.js)
  - 🟣 **shared** — 두 strain 모두 보유
  - 🔴 **only A** — Strain A만 보유
  - 🔵 **only B** — Strain B만 보유
  - ⚪ **absent** — 둘 다 없음
  - 1개 strain만 선택 시: 보유 = 색칠, 미보유 = 회색
- **노드 클릭**: 우측 디테일 패널에 효소 정보 (KO ID, gene symbol, EC 번호, name, 반응) 또는 화합물 정보 (formula, MW)

## KO annotation source

균주별로 KO 리스트 출처가 다릅니다. 사이드바 배지로 표시:

| Source | 균주 수 | 의미 |
|---|---:|---|
| `KEGG (assembly match)` | 9 | 우리 GCF와 동일한 NCBI assembly가 KEGG에 등록됨 → 100% strain-level 정확 |
| `KEGG (strain match)` | 1 | KEGG entry name이 우리 strain id를 포함 (E. coli BL21) |
| `KEGG (species reference)` | 28 | KEGG에는 같은 종의 reference strain만 있음 → species-level 근사 |
| `KofamScan (local)` | 8 | 같은 종 중복 그룹 내 비교를 위해 직접 KofamScan 어노테이션 (L. plantarum, L. paracasei, L. rhamnosus, L. lactis, E. coli 그룹) |

같은 종 안에서 비교 시 두 strain이 모두 species reference에 매핑되면 KO 리스트가 동일해서 차이가 안 보입니다. 그래서 의미 있는 strain 비교가 필요한 5개 그룹(11 균주)은 KofamScan으로 따로 어노테이션했습니다.

## 기술 스택

- Next.js 16.2.6 (App Router, Turbopack) · React 19 · TypeScript
- Tailwind CSS v4
- Cytoscape.js (preset layout for KEGG-style coords)
- 데이터: KEGG REST API (1회 fetch 후 정적 캐싱)

## 데이터 갱신 워크플로우

새 균주 추가 또는 재어노테이션 시 (전부 로컬에서):

```bash
# 1. Excel 재파싱 → public/strains_data.json
npm run parse

# 2. KEGG 매칭 (assembly + strain + species 매칭) → data/kegg_matches.json
npm run match-kegg

# 3. KEGG REST로 KO 받기 (assembly/strain/alone-in-species 자동 처리)
npm run fetch-kegg-ko

# 4. 같은 종 중복 그룹 KofamScan (WSL/Linux 필요)
#    한 번만 셋업: bash scripts/wsl/install-kofamscan.sh
bash scripts/wsl/download-genomes.sh
bash scripts/wsl/annotate-all.sh   # idempotent

# 5. KofamScan 결과를 JSON에 머지 (fetch-kegg-ko가 이미 처리)
npm run fetch-kegg-ko

# 6. (한 번만) KEGG pathway KGML + KO/compound 메타 캐시
npm run fetch-pathways
npm run fetch-kegg-meta

# 7. 결과 commit + push
git add public/ data/kegg_matches.json
git commit -m "Update KO data"
git push   # Railway 자동 배포
```

## 로컬 실행

```bash
npm install
npm run dev          # http://localhost:3000
```

## Railway 배포

이 repo는 Railway가 자동으로 Next.js로 감지합니다. `nixpacks` 빌더가 `npm install` → `npm run build` → `npm run start` 순으로 실행. 환경변수 불필요.

GitHub push 시 자동 재배포.

## 디렉토리 구조

```
pathway-viz/
├── public/
│   ├── strains_data.json          # 46 균주 메타 + KO 리스트 (~900 KB)
│   ├── pathways/                  # 52개 KEGG pathway KGML 파싱 결과 (~3 MB)
│   ├── kegg-meta/                 # KO + compound 메타데이터 (~1 MB)
│   └── ...
├── src/
│   ├── app/                       # Next.js App Router
│   ├── components/                # PathwayApp, CytoscapeGraph, NodeDetailPanel 등
│   ├── lib/                       # strains, pathways, kegg-meta 로더
│   └── types/                     # Strain, Pathway, KoMeta 타입
├── scripts/
│   ├── parse-excel.ts             # Excel → strains_data.json
│   ├── match-kegg.ts              # GCF → KEGG organism 매칭
│   ├── fetch-kegg-ko.ts           # KEGG REST → KO 리스트
│   ├── fetch-pathways.ts          # KGML → cytoscape JSON
│   ├── fetch-kegg-meta.ts         # KO/compound 메타데이터 캐시
│   └── wsl/                       # KofamScan 로컬 파이프라인 (WSL/Linux 전용)
└── data/                          # 로컬 작업 디렉토리 (대부분 gitignored)
    ├── genomes/                   # GCF FASTA (134 MB, gitignored)
    ├── ko/                        # KofamScan 출력 (이미 strains_data.json에 머지됨)
    └── kegg_matches.json          # 매칭 결정 기록 (committed)
```
