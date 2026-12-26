// Reception content. A visit combines one entry from each pool.
window.DressLabGuestContent = {
  names: "유리 나린 소미 해나 하린 슬기 서우 윤슬 다온 하늘 은재 예림 이솔 지유 소라 단비 채원 라희 서진 설아 가을 초희 아라 나비 다혜 미소 해솔 연두".split(" "),
  visits: [
    { id: "photo", reason: "오늘은 제 첫 프로필 사진을 찍어요.", greeting: "카메라 앞에만 서면 굳어 버려요.",
      story: "사진관 예약만 세 번을 미뤘거든요." },
    { id: "friend", reason: "친구가 여기 꼭 가 보랬어요.", greeting: "친구가 저보다 더 기대하고 있어요.",
      story: "친구랑 옷을 바꿔 입은 게 시작이었어요." },
    { id: "stage", reason: "밴드 첫 공연에 입을 옷을 찾고 있어요.", greeting: "맨 뒷줄에서도 제가 잘 보일까요?",
      story: "드럼 뒤에 앉으면 신발도 안 보이거든요." },
    { id: "brave", reason: "늘 입던 옷에서 벗어나 보고 싶어요.", greeting: "오늘은 낯선 옷도 한번 입어 볼게요.",
      story: "어제도 똑같은 옷을 두 벌이나 샀지 뭐예요." },
    { id: "trip", reason: "내일 혼자 기차 여행을 떠나요.", greeting: "작은 가방 하나만 들고 갈 거예요.",
      story: "종점에서 내려서 바다까지 걸을 거예요." },
    { id: "meet", reason: "오랜만에 소꿉친구를 만나러 가요.", greeting: "한눈에 절 알아볼 수 있을까요?",
      story: "학교 앞 문방구에서 만나기로 했어요." },
    { id: "date", reason: "좋아하는 사람과 전시를 보러 가요.", greeting: "저… 너무 신경 쓴 티는 안 났으면 해요.",
      story: "작품 얘기로 먼저 말을 걸어 볼까 해요." },
    { id: "dance", reason: "초대장을 받았어요. 첫 무도회예요!", greeting: "한 바퀴 돌면 어떤 모습일지 궁금해요.",
      story: "거울 보면서 인사만 열 번 연습했어요." },
    { id: "birthday", reason: "생일이라 저한테 선물하러 왔어요.", greeting: "오늘은 제가 주인공이에요!",
      story: "매년 같은 자리에서 생일 사진을 찍어요." }
  ],
  // Each pair of preference pools is disjoint. Use the wardrobe's exact tags.
  tastes: [
    ["레이스","리본","러블리","로맨틱"], ["스포티","스트리트","캐주얼","데님"],
    ["미니멀","단정한","클래식","프레피"], ["고딕","펑크","체인","벨벳"],
    ["내추럴","코튼","니트","포근한"], ["골드","발레","별빛","크리스털"],
    ["체크","마린","스트라이프","레트로"]
  ],
  colors: ["핑크","레드","블루","퍼플","그린","브라운","베이지","화이트","블랙"],
  voices: ["shy","frank","lively"],
  outlooks: ["curious","careful","dreamy"],
  skins: ["#FAEDED","#FCE4D6","#F7D2BE","#F3D6CA","#E4BA9A","#C3896A","#AE7357"],
  irises: ["#835032","#405B83","#5B436B","#42594D","#A95872","#773647","#535164"],
  outfits: [
    ["harbor-pleats","harbor-sailor","loafer"], ["denim","daisy-blouse","court"],
    ["basic-charcoal-pants","lemon-polo","court"], ["tennis","breeze-tee","high-top"],
    ["circuit-cargo","circuit-track","high-top"], ["picnic","berry-gingham","mary-jane"],
    ["camel","basic-white-tee","trench","loafer"], ["cherry-ruffles","cherry-blouse","ballet"],
    ["plaid","thunder-tee","combat"], ["meadow","ballet"], ["polka","mary-jane"]
  ],
  memories: [
    ["beret","할머니가 떠 주신 모자랑 꼭 닮았어요."],
    ["tiara","어릴 땐 종이 왕관도 쓰고 잤어요."],
    ["luna","동화책 속 밤하늘이 딱 이랬어요."],
    ["combat","언니가 공연 때 이런 워커를 신었어요."],
    ["round-glasses","이거 쓰니까 옛날 졸업 사진 같아요."],
    ["ballet","발레를 그만둔 뒤로 처음 신어 봐요."],
    ["cafe","엄마 가게 앞치마랑 똑같아요."],
    ["cat-knit","우리 집 고양이 귀도 이렇게 쫑긋해요."],
    ["muffler","언니랑 돌려 쓰던 목도리가 생각나요."],
    ["sunhat","바닷가에서 날려 보낸 모자랑 똑같아요!"]
  ]
};
