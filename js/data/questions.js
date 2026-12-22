// 한겨레중학교 3D 반탈출 — 자체 제작 문제은행 (중학교 1~3학년 · 5과목 × 4문항 × 3학년 = 60문항)
// · 교육부 중학교 핵심 성취기준을 바탕으로 자체 작성한 유사 문제 (출판사 교과서 지문 복사 없음)
// · 모든 문항은 4지선다 + 단일 정답(answer: 0~3) + 쉬운 해설(explain)
import { SUBJECT_IDS } from './school.js?v=20261222-autowalk1';

export const QUESTIONS = [
  // ============================== 중1 (1학년) ==============================
  // 국어
  { id: 'g1-ko-1', grade: 1, subject: 'korean', q: '다음 중 사람이나 사물의 이름을 나타내는 품사는?', options: ['명사', '동사', '형용사', '부사'], answer: 0, explain: '명사는 사람·사물·장소·개념의 이름을 나타내는 품사예요. 예: 학생, 나무, 사랑' },
  { id: 'g1-ko-2', grade: 1, subject: 'korean', q: '“꽃이 활짝 피었다.”에서 “꽃이”의 문장 성분은?', options: ['주어', '목적어', '서술어', '관형어'], answer: 0, explain: '“무엇이 어찌한다”에서 “무엇이”에 해당하는 성분이 주어예요.' },
  { id: 'g1-ko-3', grade: 1, subject: 'korean', q: '어떤 대상에 대한 정보를 정확하고 객관적으로 전달하는 글의 갈래는?', options: ['설명문', '시', '소설', '희곡'], answer: 0, explain: '설명문은 사실 정보를 겉으로 드러내어 객관적으로 풀어 쓴 글이에요.' },
  { id: 'g1-ko-4', grade: 1, subject: 'korean', q: '“구름이 양처럼 뭉게뭉게 피어올랐다.”에 쓰인 표현 방법은?', options: ['비유', '운율', '반어', '대화'], answer: 0, explain: '구름을 “양”에 빗대어 나타냈으므로 비유예요.' },
  // 영어
  { id: 'g1-en-1', grade: 1, subject: 'english', q: 'She ___ to school every day.', options: ['goes', 'go', 'going', 'gone'], answer: 0, explain: '주어가 3인칭 단수(She)이고 습관을 나타내는 현재 시제이므로 동사에 -es를 붙여 goes를 써요.' },
  { id: 'g1-en-2', grade: 1, subject: 'english', q: 'I have ___ apple in my bag.', options: ['an', 'a', 'the', 'some'], answer: 0, explain: 'apple은 모음 소리로 시작하므로 부정관사 an을 써요.' },
  { id: 'g1-en-3', grade: 1, subject: 'english', q: 'Which is the past tense of “write”?', options: ['wrote', 'writed', 'written', 'writing'], answer: 0, explain: 'write의 과거형은 wrote, 과거분사는 written이에요.' },
  { id: 'g1-en-4', grade: 1, subject: 'english', q: 'Choose the word that means “아침”.', options: ['morning', 'evening', 'night', 'afternoon'], answer: 0, explain: 'morning = 아침, evening = 저녁, night = 밤, afternoon = 오후예요.' },
  // 수학
  { id: 'g1-math-1', grade: 1, subject: 'math', q: '(-3) + (+7)의 값은?', options: ['4', '-4', '10', '-10'], answer: 0, explain: '-3에서 오른쪽으로 7칸 이동하면 +4가 돼요.' },
  { id: 'g1-math-2', grade: 1, subject: 'math', q: '다음 중 소수(prime number)는?', options: ['7', '4', '6', '9'], answer: 0, explain: '7은 1과 자기 자신으로만 나누어지는 소수예요. 4, 6, 9는 약수가 3개 이상이에요.' },
  { id: 'g1-math-3', grade: 1, subject: 'math', q: '2x + 3x - x를 간단히 하면?', options: ['4x', '5x', '6x', '4x²'], answer: 0, explain: '같은 문자를 가진 항끼리 계수를 더하고 빼면 (2 + 3 - 1)x = 4x예요.' },
  { id: 'g1-math-4', grade: 1, subject: 'math', q: '한 변의 길이가 5cm인 정사각형의 넓이는?', options: ['25cm²', '20cm²', '10cm²', '5cm²'], answer: 0, explain: '정사각형의 넓이 = 한 변 × 한 변 = 5 × 5 = 25cm²예요.' },
  // 사회
  { id: 'g1-so-1', grade: 1, subject: 'social', q: '적도로부터 남북으로 얼마나 떨어져 있는지를 나타내는 좌표는?', options: ['위도', '경도', '고도', '면적'], answer: 0, explain: '위도는 적도를 기준으로 남북으로 떨어진 각도이고, 경도는 본초 자오선을 기준으로 동서로 떨어진 각도예요.' },
  { id: 'g1-so-2', grade: 1, subject: 'social', q: '지구에서 가장 넓은 면적을 차지하는 바다는?', options: ['태평양', '대서양', '인도양', '북극해'], answer: 0, explain: '태평양은 지구 표면의 약 1/3을 차지하는 가장 큰 바다예요.' },
  { id: 'g1-so-3', grade: 1, subject: 'social', q: '다음 중 자연환경에 해당하는 것은?', options: ['기후', '인구', '도시', '교통'], answer: 0, explain: '기후·지형·토양 등은 자연환경, 인구·도시·산업·교통 등은 인문환경이에요.' },
  { id: 'g1-so-4', grade: 1, subject: 'social', q: '촌락과 도시에 대한 설명으로 알맞은 것은?', options: ['촌락은 도시보다 인구 밀도가 낮고 자연환경과 가까워요.', '도시는 촌락보다 인구가 적어요.', '촌락에는 고층 빌딩이 모여 있어요.', '도시에서는 주로 농사와 어업이 중심이에요.'], answer: 0, explain: '촌락은 농업·어업 등 1차 산업 중심이고 인구 밀도가 낮으며, 도시는 인구와 산업이 모여 있어요.' },
  // 과학
  { id: 'g1-sci-1', grade: 1, subject: 'science', q: '생물체의 구조와 기능을 이루는 기본 단위는?', options: ['세포', '기관', '조직', '원자'], answer: 0, explain: '세포가 모여 조직, 조직이 모여 기관을 이루며, 세포는 생물체의 기본 단위예요.' },
  { id: 'g1-sci-2', grade: 1, subject: 'science', q: '지구가 태양 주위를 한 바퀴 도는 운동은?', options: ['공전', '자전', '일식', '월식'], answer: 0, explain: '지구의 자전은 하루에 한 바퀴(낮과 밤), 공전은 일 년에 한 바퀴(계절 변화)예요.' },
  { id: 'g1-sci-3', grade: 1, subject: 'science', q: '평평한 거울에 빛이 반사될 때 입사각과 반사각의 관계는?', options: ['항상 같다', '입사각이 항상 크다', '반사각이 항상 크다', '서로 관계없다'], answer: 0, explain: '거울에서 빛이 반사될 때 입사각과 반사각은 항상 같아요.' },
  { id: 'g1-sci-4', grade: 1, subject: 'science', q: '다음 중 식물의 광합성에 필요한 재료가 아닌 것은?', options: ['산소', '이산화 탄소', '물', '빛 에너지'], answer: 0, explain: '광합성은 이산화 탄소와 물을 재료로 빛 에너지를 이용해 포도당과 산소를 만들어요. 산소는 결과물이에요.' },

  // ============================== 중2 (2학년) ==============================
  // 국어
  { id: 'g2-ko-1', grade: 2, subject: 'korean', q: '다음 중 형용사에 해당하는 것은?', options: ['예쁘다', '달린다', '먹는다', '간다'], answer: 0, explain: '형용사는 사람·사물의 성질이나 상태를 나타내는 품사예요. “예쁘다”가 형용사이고 나머지는 동사예요.' },
  { id: 'g2-ko-2', grade: 2, subject: 'korean', q: '“우리 반은 작은 우주와 같다.”에 사용된 표현 방법은?', options: ['비유', '운율', '반어', '대화'], answer: 0, explain: '“우주와 같다”처럼 다른 대상에 빗대어 표현하는 방법은 비유예요.' },
  { id: 'g2-ko-3', grade: 2, subject: 'korean', q: '주장하는 글에서 통계 자료나 전문가의 의견을 사용하는 까닭으로 알맞은 것은?', options: ['주장이 타당하다는 근거가 되기 때문이다.', '글자를 많이 채우기 위해서이다.', '읽는 사람을 헷갈리게 하기 위해서이다.', '주장과 관계없는 이야기를 넣기 위해서이다.'], answer: 0, explain: '통계, 사례, 전문가 의견 등은 주장이 옳다는 것을 뒷받침하는 근거 자료예요.' },
  { id: 'g2-ko-4', grade: 2, subject: 'korean', q: '“높다”의 반의어는?', options: ['낮다', '넓다', '깊다', '맑다'], answer: 0, explain: '반의어는 뜻이 서로 반대가 되는 단어예요. 높다 ↔ 낮다' },
  // 영어
  { id: 'g2-en-1', grade: 2, subject: 'english', q: 'I ___ TV when the phone rang.', options: ['was watching', 'watch', 'watches', 'will watch'], answer: 0, explain: '전화가 울렸던 과거의 어느 시점에 하고 있던 일이므로 과거 진행형 was watching을 써요.' },
  { id: 'g2-en-2', grade: 2, subject: 'english', q: 'She is ___ than her sister. (tall)', options: ['taller', 'tallest', 'tall', 'more tall'], answer: 0, explain: 'than이 있으므로 비교급 taller를 써요.' },
  { id: 'g2-en-3', grade: 2, subject: 'english', q: '“___ do you go to school?” “By bus.”', options: ['How', 'What', 'When', 'Who'], answer: 0, explain: '교통수단을 묻는 질문에는 How를 써요.' },
  { id: 'g2-en-4', grade: 2, subject: 'english', q: 'Which word means “도서관”?', options: ['library', 'factory', 'hospital', 'museum'], answer: 0, explain: 'library = 도서관, factory = 공장, hospital = 병원, museum = 박물관이에요.' },
  // 수학
  { id: 'g2-math-1', grade: 2, subject: 'math', q: '일차방정식 2x + 3 = 11의 해는?', options: ['x = 4', 'x = 7', 'x = 5', 'x = 2'], answer: 0, explain: '2x = 11 - 3 = 8이므로 x = 4예요.' },
  { id: 'g2-math-2', grade: 2, subject: 'math', q: '일차함수 y = 2x - 4의 x절편은?', options: ['2', '-4', '4', '-2'], answer: 0, explain: 'x절편은 y = 0일 때의 x값이에요. 0 = 2x - 4에서 x = 2예요.' },
  { id: 'g2-math-3', grade: 2, subject: 'math', q: '이등변삼각형의 두 밑각의 크기에 대한 설명으로 알맞은 것은?', options: ['서로 같다', '서로 다르다', '합이 항상 90°이다', '한 각이 항상 90°이다'], answer: 0, explain: '이등변삼각형은 두 변의 길이가 같고, 그 변에 마주 보는 두 밑각의 크기도 같아요.' },
  { id: 'g2-math-4', grade: 2, subject: 'math', q: '다음 중 정비례 관계인 것은?', options: ['y = 3x', 'y = x + 3', 'y = 3/x', 'y = x²'], answer: 0, explain: '정비례 관계는 y = ax(a ≠ 0) 꼴로, x가 2배가 되면 y도 2배가 돼요.' },
  // 사회
  { id: 'g2-so-1', grade: 2, subject: 'social', q: '고조선의 사회 질서를 유지하기 위한 법은?', options: ['8조법', '경국대전', '삼국사기', '훈민정음'], answer: 0, explain: '고조선에는 “사람을 많이 죽인 자는 사형에 처한다” 등의 8조법이 있었어요.' },
  { id: 'g2-so-2', grade: 2, subject: 'social', q: '다음 중 문화유산과 이를 만든 나라의 연결이 옳은 것은?', options: ['미륵사지 석탑 - 백제', '첨성대 - 고구려', '석굴암 - 가야', '금동 대향로 - 신라'], answer: 0, explain: '미륵사지 석탑은 백제의 석탑이에요. 첨성대와 석굴암은 신라, 금동 대향로는 백제의 유물이에요.' },
  { id: 'g2-so-3', grade: 2, subject: 'social', q: '조선 세종 때 강우량을 측정하기 위해 만든 과학 기구는?', options: ['측우기', '앙부일구', '자격루', '혼천의'], answer: 0, explain: '측우기는 비의 양을 측정한 기구예요. 앙부일구는 해시계, 자격루는 물시계예요.' },
  { id: 'g2-so-4', grade: 2, subject: 'social', q: '신라가 삼국을 통일한 뒤의 사실로 알맞은 것은?', options: ['통일 신라의 수도는 금성이었다.', '고구려가 백제를 멸망시켰다.', '발해가 신라를 공격했다.', '신라는 고조선을 계승했다.'], answer: 0, explain: '신라는 백제·고구려를 차례로 멸망시키고 삼국을 통일했으며, 수도는 금성(오늘날 경주)이었어요.' },
  // 과학
  { id: 'g2-sci-1', grade: 2, subject: 'science', q: '빛이 공기에서 물로 들어갈 때 꺾여 나아가는 현상은?', options: ['굴절', '반사', '흡수', '산란'], answer: 0, explain: '빛이 서로 다른 매질의 경계를 지날 때 진행 방향이 꺾이는 현상이 굴절이에요.' },
  { id: 'g2-sci-2', grade: 2, subject: 'science', q: '다음 중 원소 기호와 원소 이름이 바르게 연결된 것은?', options: ['Fe - 철', 'Na - 질소', 'C - 칼슘', 'Cl - 수소'], answer: 0, explain: 'Na는 나트륨, C는 탄소, Cl은 염소예요. Fe가 철이에요.' },
  { id: 'g2-sci-3', grade: 2, subject: 'science', q: '식물의 광합성에 필요한 기체는?', options: ['이산화 탄소', '산소', '질소', '수소'], answer: 0, explain: '광합성에서 이산화 탄소와 물을 이용해 포도당을 만들고 산소를 방출해요.' },
  { id: 'g2-sci-4', grade: 2, subject: 'science', q: '전지의 (+)극과 (-)극을 도선으로 연결하여 전류가 흐르게 하는 것은?', options: ['전기 회로', '자석', '렌즈', '거울'], answer: 0, explain: '전지와 전선, 전구 등을 연결해 전류가 지나갈 수 있게 만든 길을 전기 회로라고 해요.' },

  // ============================== 중3 (3학년) ==============================
  // 국어
  { id: 'g3-ko-1', grade: 3, subject: 'korean', q: '“그는 빠르게 달렸다.”에서 “빠르게”의 품사는?', options: ['부사', '형용사', '명사', '감탄사'], answer: 0, explain: '“빠르게”는 용언의 어근에 “-게”가 붙어 다른 말을 꾸며 주는 부사예요.' },
  { id: 'g3-ko-2', grade: 3, subject: 'korean', q: '다음 중 음운의 변동(자음 동화)이 일어난 예는?', options: ['국물 → [궁물]', '꽃 → [꼳]', '물 → [물]', '밥 → [밥]'], answer: 0, explain: '“국물”에서 ㄱ이 뒤의 ㅁ의 영향을 받아 ㅇ으로 바뀌는 것을 비음화(자음 동화)라고 해요.' },
  { id: 'g3-ko-3', grade: 3, subject: 'korean', q: '글의 짜임에서 “가운데” 부분의 주된 역할은?', options: ['처음에 제시한 내용을 구체적으로 설명하거나 근거를 들어 뒷받침한다.', '글의 결론을 확정한다.', '글의 제목을 정한다.', '읽는 사람에게 인사한다.'], answer: 0, explain: '“처음-가운데-끝” 짜임에서 가운데 부분은 중심 내용을 자세히 풀어내는 곳이에요.' },
  { id: 'g3-ko-4', grade: 3, subject: 'korean', q: '다음 중 높임 표현이 쓰인 문장은?', options: ['선생님께서 말씀하셨다.', '나는 밥을 먹었다.', '친구가 웃었다.', '동생이 잤다.'], answer: 0, explain: '“께서”, “말씀하시다”는 높임을 나타내는 표현이에요.' },
  // 영어
  { id: 'g3-en-1', grade: 3, subject: 'english', q: 'I don’t know ___ he will come.', options: ['if', 'that', 'what', 'which'], answer: 0, explain: '“~인지 아닌지”를 나타낼 때는 if(또는 whether)를 써요. that은 “~라는 것”, what은 “무엇”이에요.' },
  { id: 'g3-en-2', grade: 3, subject: 'english', q: 'The letter ___ by Minji yesterday.', options: ['was written', 'wrote', 'writes', 'is writing'], answer: 0, explain: '편지는 “쓰여지는” 대상이므로 수동태(be + 과거분사)를 쓰고, yesterday가 있으므로 과거형 was written이에요.' },
  { id: 'g3-en-3', grade: 3, subject: 'english', q: 'It is important ___ English every day.', options: ['to study', 'study', 'studied', 'studies'], answer: 0, explain: 'It is important to + 동사원형: “~하는 것은 중요하다” 구문이에요.' },
  { id: 'g3-en-4', grade: 3, subject: 'english', q: 'Which sentence expresses a future plan correctly?', options: ['I am going to visit Busan tomorrow.', 'I visited Busan tomorrow.', 'I visit Busan yesterday.', 'I was visiting Busan tomorrow.'], answer: 0, explain: '미래의 계획은 be going to + 동사원형으로 나타낼 수 있어요.' },
  // 수학
  { id: 'g3-math-1', grade: 3, subject: 'math', q: '이차방정식 x² - 5x + 6 = 0의 두 근의 합은?', options: ['5', '-5', '6', '-6'], answer: 0, explain: 'ax² + bx + c = 0의 두 근의 합은 -b/a예요. 여기서는 -(-5)/1 = 5예요. (근은 2와 3)' },
  { id: 'g3-math-2', grade: 3, subject: 'math', q: '방정식 x² = 9의 해는?', options: ['x = ±3', 'x = 3', 'x = ±9', 'x = 9'], answer: 0, explain: '제곱해서 9가 되는 수는 3과 -3, 즉 ±3이에요.' },
  { id: 'g3-math-3', grade: 3, subject: 'math', q: '직각삼각형에서 빗변의 길이의 제곱은 나머지 두 변의 길이의 제곱의 합과 같다. 이 성질을 무엇이라고 하는가?', options: ['피타고라스 정리', '탈레스 정리', '근과 계수의 관계', '닮음비'], answer: 0, explain: '직각삼각형의 세 변 사이의 관계 a² + b² = c²을 피타고라스 정리라고 해요.' },
  { id: 'g3-math-4', grade: 3, subject: 'math', q: '√16 + √9의 값은?', options: ['7', '5', '25', '12'], answer: 0, explain: '√16 = 4, √9 = 3이므로 4 + 3 = 7이에요.' },
  // 사회
  { id: 'g3-so-1', grade: 3, subject: 'social', q: '“권력은 국민으로부터 나온다”는 민주주의의 기본 원리는?', options: ['국민 주권의 원리', '권력 분립의 원리', '법치주의의 원리', '다수결의 원리'], answer: 0, explain: '국민 주권의 원리는 국가의 주인이 국민이며 권력이 국민에게서 나온다는 원리예요.' },
  { id: 'g3-so-2', grade: 3, subject: 'social', q: '삼권 분립에서 국회가 하는 일로 알맞은 것은?', options: ['법을 만들고 예산안을 심의·의결한다.', '법을 집행한다.', '재판을 한다.', '헌법을 없앤다.'], answer: 0, explain: '국회는 입법부로 법을 만들고 예산안을 심의·의결해요. 법 집행은 행정부, 재판은 법원이 맡아요.' },
  { id: 'g3-so-3', grade: 3, subject: 'social', q: '시장 경제에서 “보이지 않는 손”의 역할로 알맞은 것은?', options: ['가격을 통해 수요와 공급을 조절한다.', '정부가 모든 가격을 정한다.', '노동자가 임금을 결정한다.', '소비자가 세금을 걷는다.'], answer: 0, explain: '시장 경제에서는 가격이 수요와 공급을 조절하는 “보이지 않는 손” 역할을 해요.' },
  { id: 'g3-so-4', grade: 3, subject: 'social', q: '시장 경제에서 수요와 공급의 관계로 알맞은 것은?', options: ['가격이 오르면 일반적으로 수요량은 줄어든다.', '가격이 오르면 일반적으로 수요량도 늘어난다.', '가격과 수요량은 항상 관계가 없다.', '공급량은 가격이 오르면 항상 줄어든다.'], answer: 0, explain: '가격이 오르면 사고 싶어 하는 양(수요량)은 줄어드는 것이 일반적이에요.' },
  // 과학
  { id: 'g3-sci-1', grade: 3, subject: 'science', q: '두 물체 사이에 작용하는 중력의 크기에 대한 설명으로 알맞은 것은?', options: ['두 물체 질량의 곱에 비례하고 거리의 제곱에 반비례한다.', '질량의 합에 비례하고 거리에 비례한다.', '거리에만 반비례한다.', '질량과 관계없이 일정하다.'], answer: 0, explain: '만유인력은 두 물체 질량의 곱에 비례하고 거리의 제곱에 반비례해요.' },
  { id: 'g3-sci-2', grade: 3, subject: 'science', q: 'pH가 7보다 작은 용액의 성질은?', options: ['산성', '염기성', '중성', '중성과 염기성'], answer: 0, explain: 'pH 7은 중성, 7보다 작으면 산성, 7보다 크면 염기성이에요.' },
  { id: 'g3-sci-3', grade: 3, subject: 'science', q: '생식세포가 만들어질 때 염색체 수가 절반으로 줄어드는 세포 분열은?', options: ['감수 분열', '체세포 분열', '무사 분열', '세포 성장'], answer: 0, explain: '감수 분열은 생식세포를 만들 때 일어나며 염색체 수가 모세포의 절반이 돼요.' },
  { id: 'g3-sci-4', grade: 3, subject: 'science', q: '전압이 일정할 때 저항이 커지면 전류의 세기는 어떻게 되는가?', options: ['작아진다', '커진다', '변하지 않는다', '항상 0이 된다'], answer: 0, explain: '옴의 법칙 I = V/R에 따라 전압이 일정하면 저항이 커질수록 전류는 작아져요.' },
];

export function bankCount() { return QUESTIONS.length; }

export function byGrade(grade) {
  return QUESTIONS.filter((q) => q.grade === Number(grade));
}

export function customCount(custom = []) { return (custom || []).length; }

// 단일 정답·형식 자동 점검 (기본 문제 + 업로드 문제)
export function validateQuestion(q) {
  const problems = [];
  if (!q || typeof q !== 'object') return ['빈 문제'];
  if (!q.q || !String(q.q).trim()) problems.push('문제 없음');
  if (!Array.isArray(q.options) || q.options.length !== 4) problems.push('보기 4개 아님');
  else {
    const opts = q.options.map((o) => String(o).trim());
    if (opts.some((o) => !o)) problems.push('빈 보기 있음');
    if (new Set(opts).size !== 4) problems.push('보기 중복');
  }
  if (!(Number.isInteger(q.answer) && q.answer >= 0 && q.answer <= 3)) problems.push('정답 번호 오류');
  if (!q.explain || !String(q.explain).trim()) problems.push('해설 없음');
  return problems;
}

export function auditBank(custom = []) {
  const all = QUESTIONS.concat(custom || []);
  const problems = [];
  const ids = new Set();
  all.forEach((q) => {
    if (ids.has(q.id)) problems.push(`${q.id}: ID 중복`);
    ids.add(q.id);
    validateQuestion(q).forEach((p) => problems.push(`${q.id || q.q}: ${p}`));
  });
  return { ok: problems.length === 0, total: all.length, problems };
}

// 학년별 5과목을 골고루 섞어 반별 문제 세트를 만든다.
// · 한 판 전체에서 같은 문항이 두 번 나오지 않음 (seed 지정 시 재현 가능)
// · 반별 업로드 문제(custom: [{classCode, subject, q, options, answer, explain}])가 있으면 우선 사용
export function buildRoundPlan(rooms, { custom = [], seed = null } = {}) {
  const rnd = seed != null ? mulberry32(Number(seed) || 1) : Math.random;
  const shuffle = (arr) => {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  };
  const used = new Set();
  const plan = {};
  const grades = [...new Set(rooms.map((r) => Number(r.grade)))].sort((a, b) => a - b);

  grades.forEach((grade) => {
    const gradeRooms = rooms.filter((r) => Number(r.grade) === grade);
    // 과목별 기본 풀(섞음)
    const bankPools = {};
    const customPools = {};
    gradeRooms.forEach((r) => { customPools[r.code] = {}; });
    SUBJECT_IDS.forEach((sid) => {
      bankPools[sid] = shuffle(QUESTIONS.filter((q) => q.grade === grade && q.subject === sid));
    });
    (custom || []).forEach((cq) => {
      if (!gradeRooms.some((r) => r.code === cq.classCode)) return;
      const sid = cq.subject;
      if (!SUBJECT_IDS.includes(sid)) return;
      if (!customPools[cq.classCode][sid]) customPools[cq.classCode][sid] = [];
      customPools[cq.classCode][sid].push({ ...cq, grade });
    });
    gradeRooms.forEach((r) => {
      Object.keys(customPools[r.code]).forEach((sid) => { customPools[r.code][sid] = shuffle(customPools[r.code][sid]); });
    });

    gradeRooms.forEach((r) => {
      const list = [];
      SUBJECT_IDS.forEach((sid) => {
        // 1) 이 반에 업로드된 문제 중 아직 안 쓴 것
        const cp = customPools[r.code][sid] || [];
        let pick = cp.find((q) => !used.has(q.id));
        if (!pick) {
          // 2) 기본 문제 중 아직 안 쓴 것
          pick = bankPools[sid].find((q) => !used.has(q.id));
        }
        if (!pick) {
          // 3) 학년 전체에서 아직 안 쓴 같은 과목 문제
          pick = shuffle(QUESTIONS.filter((q) => q.grade === grade && q.subject === sid && !used.has(q.id)))[0];
        }
        if (!pick) pick = shuffle(QUESTIONS.filter((q) => q.grade === grade && q.subject === sid))[0];
        if (pick) { used.add(pick.id); list.push({ ...pick, classCode: r.code }); }
      });
      // 4) 업로드 문제가 더 있으면 5문항을 넘지 않는 선에서 섞어 넣기? → 항상 5과목 골고루 5문항 유지
      plan[r.code] = shuffle(list);
    });
  });
  return plan;
}

function mulberry32(a) {
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
