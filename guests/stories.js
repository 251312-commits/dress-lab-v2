/* One record per visit. The person can return, the visit ID is never reused. */
(() => {
  "use strict";
  const scenes = {
    photo: ["네 번째 예약", "오후 두 시 · 사진관", "사진가",
      "셔터 소리가 나자 굳었던 어깨가 조금 내려갔다.",
      "방금 웃은 거 봤어요? 이 컷, 보정 없이 써도 되겠는데요.",
      "그럼 그걸로 할게요. 저도 제가 이렇게 웃는 줄 몰랐어요."],
    friend: ["바꿔 입던 사이", "토요일 · 단골 카페", "친구",
      "친구는 잠깐 말이 없더니 테이블 건너로 몸을 기울였다.",
      "내가 거기 가 보라고 했잖아. 근데 이건 나도 빌려 입고 싶다.",
      "오늘은 안 돼. 다음엔 같이 가자!"],
    stage: ["맨 뒷줄까지", "첫 곡이 끝난 뒤 · 소극장", "밴드 멤버",
      "첫 곡이 끝나자 드럼 쪽을 가리키며 누군가 이름을 외쳤다.",
      "들었어? 드럼 솔로 때 맨 뒷줄 애들까지 일어난 거!",
      "다음 곡은 내가 먼저 나갈게. 드럼 뒤에만 있긴 아깝잖아."],
    brave: ["늘 고르던 자리", "퇴근길 · 옷 가게", "동료",
      "쇼윈도에 비친 모습이 낯설어 한 발 뒤로 물러났다.",
      "지금 유리에 비친 네 모습, 한참 보고 있던 거 알아?",
      "응. 다음엔 저기 걸린 것도 입어 보려고. 전엔 그냥 지나쳤는데."],
    trip: ["종점에서 한 정거장", "이튿날 · 바닷가행 열차", "옆자리 여행객",
      "기차가 터널을 지나자 유리창 가득 바다가 들어왔다.",
      "창에 비친 모습이 엽서 같아요. 한 장 찍어 드릴까요?",
      "좋아요. 혼자 온 여행이라 풍경만 잔뜩 찍고 있었거든요."],
    meet: ["알아보는 방법", "해 질 무렵 · 학교 앞 문방구", "소꿉친구",
      "문방구 앞을 지나기도 전에 익숙한 목소리가 들렸다.",
      "아무리 멋을 내도 넌 걸을 때 손을 꼭 그렇게 흔들더라.",
      "너도 그대로야. 여전히 내 이름부터 크게 부르네."],
    date: ["그림 두 점 사이", "저녁 여섯 시 · 제2전시실", "데이트 상대",
      "두 사람은 같은 그림 앞에서 한참을 서 있었다.",
      "아까부터 그림 말고 유리에 비친 널 보고 있었어.",
      "그럼 다음 전시도 같이 볼래? 이번엔 내 쪽을 보고 대답해 줘."],
    dance: ["한 바퀴 더", "첫 왈츠 · 연회장", "댄스 파트너",
      "몇 번이나 연습했던 인사는 첫 소절에 다 잊어버렸다.",
      "인사할 때보다 춤출 때가 훨씬 자연스러운데요?",
      "그럼 인사는 나중에 할까요? 아직 한 곡 남았어요."],
    birthday: ["올해의 한 장", "촛불을 끄기 직전 · 생일 파티", "친구",
      "지난해와 같은 자리에 케이크를 놓고 카메라를 맞췄다.",
      "잠깐, 케이크 좀 옆으로 치울게. 오늘 옷이 다 가려지잖아!",
      "올해는 같이 찍자. 내년엔 이 사진을 여기 세워 둘래."]
  };

  const copy = value => JSON.parse(JSON.stringify(value));
  function snapshot(active, rig, wardrobe) {
    const hair = window.DressLabHairCare.getState();
    const cosmetics = rig.facialCare.cosmetics;
    const outfit = wardrobe.equippedIds;
    // Freeze even default colours. Keep arrival makeup separate from a care save.
    return copy({ ...active, personId: active.personId || active.id,
      body: window.dressLabBodyShape?.getState() || active.body,
      face: window.dressLabFace?.getState() || active.face,
      skin: window.dressLabSkinTone?.getColor() || active.skin,
      hair: hair.appearance, hairColor: hair.color,
      cosmetics: { makeup: cosmetics.makeup, makeupAlpha: cosmetics.makeupAlpha },
      outfit, dyes: Object.fromEntries(outfit.map(id => [id, wardrobe.getItemState(id).color])),
      history: [], seen: [] });
  }

  function refill(queue, departed, archive, available, hair) {
    const others = departed ? [...queue, departed] : queue;
    const fresh = window.DressLabVisits.createGuest(others, available, hair);
    const people = new Map();
    for (const entry of archive) {
      people.delete(entry.guest.personId);
      people.set(entry.guest.personId, entry);
    }
    const latest = [...people.values()].reverse();
    const next = latest.filter(({ guest }) => !others.some(g =>
      g.name === guest.name || (g.personId || g.id) === guest.personId));
    if (archive.length && archive.length % 3 === 0 && next.length) {
      const guest = copy(next.at(-1).guest);
      const reasons = window.DressLabGuestContent.visits.filter(v =>
        v.id !== guest.reason && !others.some(g => g.reason === v.id));
      return { ...guest, previousId: guest.id, id: fresh.id,
        reason: reasons[Math.floor(Math.random() * reasons.length)].id, history: [], seen: [] };
    }
    // Avoid introducing a second person with the same name while names remain.
    const free = window.DressLabGuestContent.names.filter(name =>
      !others.some(g => g.name === name) && !latest.some(e => e.guest.name === name));
    if (free.length) fresh.name = free[Math.floor(Math.random() * free.length)];
    return fresh;
  }

  function returnLine(last) {
    const memory = {
      photo:"덕분에 프로필 사진을 드디어 바꿨어요!",
      friend:"그날 친구가 제 옷을 빌려 갈 뻔했다니까요.",
      stage:"첫 공연 때 맨 뒤에서도 제 이름을 불러 줬어요.",
      brave:"그날 이후로 새로운 옷을 자꾸 입어 봐요.",
      trip:"기차에서 찍은 사진, 아직도 제 배경 화면이에요.",
      meet:"그 친구가 저를 걸음걸이로 알아봤대요.",
      date:"그날 전시 보고 나서 다음 약속도 잡았어요.",
      dance:"그날 왈츠를 두 곡이나 췄어요!",
      birthday:"지난 생일 사진을 책상에 세워 뒀어요."
    };
    return memory[last.guest.reason];
  }

  function review(guest, items) {
    const worn = guest.outfit.map(id => items.find(t => t.id === id)).filter(Boolean).reverse();
    const polite = ["photo","trip","dance"].includes(guest.reason);
    if (!worn.length) return polite ? "오늘은 표정이 제일 먼저 눈에 들어오네요." : "오늘은 네 표정이 제일 먼저 눈에 들어와.";
    const has = (item, pool) => item.tags.some(tag => pool.includes(tag.replace(/^#/, "")));
    const colorOf = item => window.DressLabReview.classifyColor(guest.dyes[item.id])?.family;
    const loved = worn.find(t => has(t, guest.likes) || colorOf(t) === guest.favorite);
    const daring = worn.find(t => has(t, guest.dislikes) || colorOf(t) === guest.avoidColor);
    const item = loved || daring || worn[0];
    const label = item.name;
    if (loved && colorOf(item) === guest.favorite) {
      return label + ", " + guest.favorite + " 계열이라 얼굴이 더 환해 " + (polite ? "보여요." : "보여.");
    }
    if (daring && !loved) {
      return label + ", " + (polite ? "처음엔 낯설었는데 볼수록 눈이 가네요." : "평소의 너랑은 좀 달라. 아직 낯설긴 해.");
    }
    const specific = {
      photo: "사진에 질감까지 다 나왔어요. 한 장 더 찍을까요?",
      friend: "이거 고를 때 내 생각 안 났어? 내가 딱 좋아하는 건데!",
      stage: "무대 조명 받으니까 리허설 때랑 느낌이 확 달라.",
      brave: "처음 보는 스타일인데 벌써 네 옷 같아.",
      trip: "창가에 앉으니까 색이 더 잘 보이네요.",
      meet: "우리 졸업 앨범 속 네 모습이랑 나란히 놓고 싶다.",
      date: "저 그림이랑 색이 잘 어울려. 여기 잠깐 서 볼래?",
      dance: "한 바퀴 돌 때마다 조명에 색이 다르게 비쳐요.",
      birthday: "사진에 꼭 나오게 찍자. 내년에도 기억나게."
    };
    return label + ", " + specific[guest.reason];
  }

  function story(guest, items, archive) {
    const [title, place, role, opening, response, ending] = scenes[guest.reason];
    const candidates = [...archive].reverse().filter(e =>
      e.guest.personId !== guest.personId && e.guest.name !== guest.name);
    // Prefer someone with a shared garment. Link the exact visit, not their future look.
    const link = candidates.find(e => e.guest.outfit.some(id => guest.outfit.includes(id))) || candidates[0];
    const shared = link?.guest.outfit.find(id => guest.outfit.includes(id));
    const sharedName = items.find(t => t.id === shared)?.name;
    const contact = link?.guest.name;
    const date = guest.reason === "date";
    const speaker = contact && !date ? contact + " · " + role : role;
    const lines = [
      ["", opening, "wide"],
      [speaker, response, "other"],
      [speaker, review(guest, items), "other"]
    ];
    if (link) {
      const polite = ["photo","trip","dance"].includes(guest.reason);
      const message = sharedName
        ? "우리 둘 다 " + sharedName + "! 같은 의상실에서 골랐는데 " + (polite ? "느낌이 다르네요." : "이렇게 다르다니.")
        : guest.reason === "friend" ? "내가 보낸 세 컷 사진 기억나? 이제 네 사진도 보여 줘."
        : polite ? "저도 거기서 이 옷을 골랐어요. 거울 앞에서 세 컷 찍는 곳 맞죠?"
        : "혹시 그 의상실 다녀왔어? 나도 거기서 거울 앞에 서서 세 컷 찍었는데!";
      lines.push([date ? contact + " · 전시 안내를 맡은 친구" : speaker, message, "contact"]);
    }
    lines.push([guest.name, ending, "guest"]);
    return { title, place, lines, contactId: link?.guest.id || null };
  }

  // A recurring supporting character for the gallery. Other first-time scenes
  // have an off-camera speaker until the shop has another visitor on file.
  function datePartner(guest) {
    return { ...guest, hair: "pixie", hairColor: "#423548", skin: "#F7D2BE",
      cosmetics: { makeup: null, makeupAlpha: [0,0] },
      face: { ...guest.face, eyeShape:"eyes02", irisShape:"eyes01", eyeColor:"#433844",
        eyeSize:92, expression:"natural", mouthShape:"smile" },
      body: { ...guest.body, head:96, upperTorso:110, neckWidth:106, bust:80, waist:105 },
      outfit: ["basic-charcoal-pants","basic-white-tee","trench","loafer","round-glasses"],
      dyes: { trench:"#65617C" } };
  }
  window.DressLabStories = { snapshot, refill, story, datePartner, returnLine };
})();
