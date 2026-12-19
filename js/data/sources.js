// 한겨레중학교 3D 반탈출 — 출처(라이선스) 목록
// 사진은 Wikimedia Commons 에서 자유 이용 라이선스(CC0 / CC BY / CC BY-SA)만 사용했습니다.
export const PHOTO_SOURCES = [
  {
    file: 'assets/hero-school.jpg (원본: Bitgaon middle school gwangmyeong gyeonggido republic of korea.jpg)',
    ko: '홈 배너 배경 · 경기도 광명시 소재 중학교 외관 예시 사진 (실제 한겨레중학교와 무관, 간판 부분 합성 제거)',
    en: 'Home banner background · illustrative exterior of a middle school in Gwangmyeong, Korea (not the actual school; name sign removed)',
    lic: 'CC BY-SA 3.0',
    author: 'Xaos (Wikimedia Commons)',
    page: 'https://commons.wikimedia.org/wiki/File:Bitgaon_middle_school_gwangmyeong_gyeonggido_republic_of_korea.jpg',
  },
];

export const CODE_SOURCES = [
  { name: 'Three.js r160', lic: 'MIT License', url: 'https://threejs.org/' },
  { name: 'SheetJS Community Edition (xlsx.full.min.js)', lic: 'Apache-2.0', url: 'https://sheetjs.com/' },
  { name: 'Wikimedia Commons 사진 (CC BY-SA 3.0)', lic: 'CC BY-SA 3.0', url: 'https://commons.wikimedia.org/' },
];

export const RESEARCH = [
  {
    id: 'sailer',
    cite: 'Sailer, M., & Homner, L. (2020). The Gamification of Learning: a Meta-analysis. Educational Psychology Review, 32, 77–112.',
    url: 'https://doi.org/10.1007/s10648-019-09498-w',
    bars: [
      { key: 'admin.researchCog', g: 0.49, k: 19, n: 1686, color: '#3b82f6' },
      { key: 'admin.researchMot', g: 0.36, k: 16, n: 2246, color: '#8b5cf6' },
      { key: 'admin.researchBeh', g: 0.25, k: 9, n: 951, color: '#16a566' },
    ],
  },
  {
    id: 'wang',
    cite: 'Wang, A. I., & Tahir, R. (2020). The effect of using Kahoot! for learning – A literature review. Computers & Education, 149, 103818.',
    url: 'https://doi.org/10.1016/j.compedu.2020.103818',
  },
];
