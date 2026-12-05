export interface ReadingVocabGroup {
  id: string;
  code: string;
  name: string;
  shortName: string;
}

export interface ReadingVocabItem {
  id: string;
  groupId: string;
  word: string;
  meaning: string;
  note: string;
  acceptedAnswers?: string[];
}

export interface ReadingQuickRule {
  num: number;
  title: string;
  description: string;
  highlights?: string[];
}

export const READING_VOCAB_GROUPS: ReadingVocabGroup[] = [
  {
    id: "g1",
    code: "Nhóm 1",
    name: "Từ vựng bắt buộc trong câu hỏi",
    shortName: "Từ câu hỏi",
  },
  {
    id: "g2",
    code: "Nhóm 2",
    name: "Tiền bạc & Giá cả",
    shortName: "Tiền bạc & Giá",
  },
  {
    id: "g3",
    code: "Nhóm 3",
    name: "Né tránh, Chê bai & Sự cố",
    shortName: "Né tránh & Chê bai",
  },
  {
    id: "g4",
    code: "Nhóm 4",
    name: "Công việc, Đào tạo & Chuẩn bị",
    shortName: "Công việc & Đào tạo",
  },
  {
    id: "g5",
    code: "Nhóm 5",
    name: "Thời tiết, Địa điểm & Không gian",
    shortName: "Địa điểm & Không gian",
  },
  {
    id: "g6",
    code: "Nhóm 6",
    name: "Danh từ đời sống hay làm tắc câu",
    shortName: "Danh từ đời sống",
  },
];

export const READING_PART4_VOCAB: ReadingVocabItem[] = [
  // [NHÓM 1: TỪ VỰNG BẮT BUỘC TRONG CÂU HỎI]
  { id: "g1-01", groupId: "g1", word: "prefer", meaning: "thích hơn", note: "Động từ chọn lọc" },
  { id: "g1-02", groupId: "g1", word: "avoid", meaning: "tránh né", note: "= steer clear of / stay away from" },
  { id: "g1-03", groupId: "g1", word: "refuse", meaning: "từ chối", note: "Động từ chọn lọc" },
  { id: "g1-04", groupId: "g1", word: "wish", meaning: "ước muốn", note: 'Hay đi với "wish I had..."' },
  { id: "g1-05", groupId: "g1", word: "regret", meaning: "hối tiếc", note: 'Thường chốt ý "training too long"' },
  { id: "g1-06", groupId: "g1", word: "suggest", meaning: "đề xuất", note: "= recommend" },
  { id: "g1-07", groupId: "g1", word: "require", meaning: "đòi hỏi, cần", note: "= need" },
  { id: "g1-08", groupId: "g1", word: "benefit from", meaning: "hưởng lợi từ", note: "= valuable lessons / helpful" },
  { id: "g1-09", groupId: "g1", word: "reduce", meaning: "giảm bớt", note: "= lower / bring down" },
  { id: "g1-10", groupId: "g1", word: "improve", meaning: "cải thiện", note: "= make better" },
  { id: "g1-11", groupId: "g1", word: "enhance", meaning: "nâng cao", note: "= develop / boost (future career)" },
  { id: "g1-12", groupId: "g1", word: "experience", meaning: "trải qua, gặp phải", note: "= go through (bad weather)" },
  { id: "g1-13", groupId: "g1", word: "seek", meaning: "tìm kiếm", note: "= look for (expert advice)" },
  { id: "g1-14", groupId: "g1", word: "important", meaning: "quan trọng", note: "= essential / necessary" },
  { id: "g1-15", groupId: "g1", word: "unimportant", meaning: "không quan trọng", note: "= not essential / never been important" },
  { id: "g1-16", groupId: "g1", word: "unnecessary", meaning: "không cần thiết", note: "= don't need" },
  { id: "g1-17", groupId: "g1", word: "ordinary", meaning: "bình thường", note: "= traditional / regular / casual (sports)" },
  { id: "g1-18", groupId: "g1", word: "traditional", meaning: "truyền thống", note: "= regular / ordinary" },
  { id: "g1-19", groupId: "g1", word: "extreme", meaning: "mạo hiểm, khắc nghiệt", note: "Trái nghĩa với traditional/ordinary" },
  { id: "g1-20", groupId: "g1", word: "flexible", meaning: "linh hoạt", note: "= hybrid / work from home" },
  { id: "g1-21", groupId: "g1", word: "selective", meaning: "kén chọn", note: "isn't a selective viewer = xem gì cũng được" },
  { id: "g1-22", groupId: "g1", word: "unusual", meaning: "khác thường", note: "= exception (ngoại lệ)" },
  { id: "g1-23", groupId: "g1", word: "disappointed", meaning: "thất vọng", note: "Cảm xúc tiêu cực" },
  { id: "g1-24", groupId: "g1", word: "impressed", meaning: "ấn tượng", note: "= surprised / amazed" },
  { id: "g1-25", groupId: "g1", word: "average quality", meaning: "chất lượng trung bình", note: "= wasn't bad, wasn't good either" },
  { id: "g1-26", groupId: "g1", word: "definitely", meaning: "chắc chắn", note: "Mức độ khẳng định cao" },
  { id: "g1-27", groupId: "g1", word: "throughout", meaning: "xuyên suốt", note: "= from start to finish" },
  { id: "g1-28", groupId: "g1", word: "overall", meaning: "nhìn chung", note: "Tổng quan cả sự kiện" },
  { id: "g1-29", groupId: "g1", word: "regularly", meaning: "thường xuyên", note: "= once a month / every week" },
  { id: "g1-30", groupId: "g1", word: "abroad", meaning: "nước ngoài", note: "= foreign country / other countries" },
  { id: "g1-31", groupId: "g1", word: "relatives", meaning: "họ hàng, người thân", note: "= family and siblings" },
  { id: "g1-32", groupId: "g1", word: "surrounding", meaning: "xung quanh", note: "= nearby areas" },
  { id: "g1-33", groupId: "g1", word: "crowding", meaning: "sự đông đúc", note: "= full of people / packed" },
  { id: "g1-34", groupId: "g1", word: "medical facilities", meaning: "cơ sở y tế", note: "= hospitals" },
  { id: "g1-35", groupId: "g1", word: "appetizers", meaning: "món khai vị", note: "= starter" },
  { id: "g1-36", groupId: "g1", word: "wide range of", meaning: "đa dạng, nhiều loại", note: "= variety / diverse" },

  // [NHÓM 2: TIỀN BẠC & GIÁ CẢ]
  { id: "g2-01", groupId: "g2", word: "pricey", meaning: "đắt đỏ", note: "= expensive" },
  { id: "g2-02", groupId: "g2", word: "costly", meaning: "tốn kém", note: "= too expensive" },
  { id: "g2-03", groupId: "g2", word: "overcharged", meaning: "bị tính giá cắt cổ", note: "= too expensive" },
  { id: "g2-04", groupId: "g2", word: "paid almost double", meaning: "trả gần gấp đôi", note: "= too expensive" },
  { id: "g2-05", groupId: "g2", word: "at the expense of", meaning: "bằng tiền của (ai đó)", note: "at the expense of residents" },
  { id: "g2-06", groupId: "g2", word: "add taxes", meaning: "đánh thêm thuế", note: "= make flights more expensive" },
  { id: "g2-07", groupId: "g2", word: "finances won't stretch", meaning: "tài chính không đủ", note: "= need to save money", acceptedAnswers: ["finances wont stretch"] },
  { id: "g2-08", groupId: "g2", word: "share the costs", meaning: "chia tiền chi phí", note: "no one to share = spent a lot" },
  { id: "g2-09", groupId: "g2", word: "bargains", meaning: "món hời, đồ giá rẻ", note: "= good deals at street market" },

  // [NHÓM 3: NÉ TRÁNH, CHÊ BAI & SỰ CỐ]
  { id: "g3-01", groupId: "g3", word: "steer clear of", meaning: "tránh xa", note: "= avoid" },
  { id: "g3-02", groupId: "g3", word: "stay away from", meaning: "tránh xa", note: "= avoid" },
  { id: "g3-03", groupId: "g3", word: "not my thing", meaning: "không hợp gu", note: "= avoid / unimportant" },
  { id: "g3-04", groupId: "g3", word: "waste of time", meaning: "phí thời gian", note: "= never enjoyed" },
  { id: "g3-05", groupId: "g3", word: "give up", meaning: "từ bỏ", note: "= lost interest" },
  { id: "g3-06", groupId: "g3", word: "turn off", meaning: "tắt đi", note: "= avoid watching" },
  { id: "g3-07", groupId: "g3", word: "abandon", meaning: "từ bỏ ý định", note: "abandon the idea of renting a car" },
  { id: "g3-08", groupId: "g3", word: "dull", meaning: "tẻ nhạt, chán", note: "= boring / not exciting" },
  { id: "g3-09", groupId: "g3", word: "uninteresting", meaning: "nhàm chán", note: "= boring" },
  { id: "g3-10", groupId: "g3", word: "time-consuming", meaning: "tốn thời gian", note: "= waste of time", acceptedAnswers: ["time consuming"] },
  { id: "g3-11", groupId: "g3", word: "chaotic", meaning: "hỗn loạn", note: "= disorganized" },
  { id: "g3-12", groupId: "g3", word: "disorganized", meaning: "thiếu tổ chức", note: "= chaotic / not well organized" },
  { id: "g3-13", groupId: "g3", word: "horrible", meaning: "kinh khủng", note: "= worst experience" },
  { id: "g3-14", groupId: "g3", word: "hassle", meaning: "phiền phức, rắc rối", note: "= struggle / difficult" },
  { id: "g3-15", groupId: "g3", word: "struggle with", meaning: "vật lộn, gặp khó với", note: "= harder than before" },
  { id: "g3-16", groupId: "g3", word: "nothing to write about", meaning: "bình thường, chẳng có gì đặc sắc", note: "= average quality" },
  { id: "g3-17", groupId: "g3", word: "exception", meaning: "ngoại lệ", note: "= unusual" },

  // [NHÓM 4: CÔNG VIỆC, ĐÀO TẠO & CHUẨN BỊ]
  { id: "g4-01", groupId: "g4", word: "essential", meaning: "thiết yếu", note: "= important / necessary" },
  { id: "g4-02", groupId: "g4", word: "necessary", meaning: "cần thiết", note: "= important" },
  { id: "g4-03", groupId: "g4", word: "properly", meaning: "đúng cách", note: "train properly" },
  { id: "g4-04", groupId: "g4", word: "well-prepared", meaning: "chuẩn bị kỹ", note: "= preparation is necessary", acceptedAnswers: ["well prepared"] },
  { id: "g4-05", groupId: "g4", word: "preparation", meaning: "sự chuẩn bị", note: "= training before participating" },
  { id: "g4-06", groupId: "g4", word: "guidance", meaning: "sự hướng dẫn", note: "= training from experts" },
  { id: "g4-07", groupId: "g4", word: "safety rules", meaning: "quy tắc an toàn", note: "Dùng trong bài Extreme sports" },
  { id: "g4-08", groupId: "g4", word: "at risk", meaning: "gặp nguy hiểm", note: "= in danger" },
  { id: "g4-09", groupId: "g4", word: "prevent injury", meaning: "phòng tránh chấn thương", note: "Dùng trong bài Sports" },
  { id: "g4-10", groupId: "g4", word: "lack experience", meaning: "thiếu kinh nghiệm", note: "= hard to get first job" },
  { id: "g4-11", groupId: "g4", word: "temporary", meaning: "tạm thời", note: "temporary jobs" },
  { id: "g4-12", groupId: "g4", word: "hybrid", meaning: "làm việc kết hợp (online & offline)", note: "= flexible" },
  { id: "g4-13", groupId: "g4", word: "work from home", meaning: "làm việc tại nhà", note: "= flexible working environment" },
  { id: "g4-14", groupId: "g4", word: "internship", meaning: "kỳ thực tập", note: "= practical training" },
  { id: "g4-15", groupId: "g4", word: "practical training", meaning: "đào tạo thực hành", note: "= working during training" },
  { id: "g4-16", groupId: "g4", word: "workload", meaning: "khối lượng công việc", note: "heavier than expected" },
  { id: "g4-17", groupId: "g4", word: "consistent", meaning: "đều đặn, nhất quán", note: "consistent workout routine" },
  { id: "g4-18", groupId: "g4", word: "routine", meaning: "thói quen, lịch trình cố định", note: "helps us do more sport" },
  { id: "g4-19", groupId: "g4", word: "in advance", meaning: "trước (lên kế hoạch trước)", note: "= plan journeys better" },
  { id: "g4-20", groupId: "g4", word: "postpone", meaning: "hoãn lại", note: "postpone vacation (bad weather)" },
  { id: "g4-21", groupId: "g4", word: "worthwhile", meaning: "xứng đáng", note: "= benefited / rewarding" },
  { id: "g4-22", groupId: "g4", word: "rewarding", meaning: "bổ ích, đáng giá", note: "= worthwhile" },

  // [NHÓM 5: THỜI TIẾT, ĐỊA ĐIỂM & KHÔNG GIAN]
  { id: "g5-01", groupId: "g5", word: "muddy", meaning: "lầy lội", note: "muddy ground (sau mưa)" },
  { id: "g5-02", groupId: "g5", word: "dusty", meaning: "bụi bặm", note: "busy, dusty city" },
  { id: "g5-03", groupId: "g5", word: "sore feet", meaning: "đau chân", note: "= walking causes a problem" },
  { id: "g5-04", groupId: "g5", word: "outdoor", meaning: "ngoài trời", note: "Trái nghĩa với indoor" },
  { id: "g5-05", groupId: "g5", word: "indoor", meaning: "trong nhà", note: "stay indoors" },
  { id: "g5-06", groupId: "g5", word: "remote", meaning: "hẻo lánh, xa xôi", note: "= few tourists" },
  { id: "g5-07", groupId: "g5", word: "wild", meaning: "hoang dã", note: "wild river / remote areas" },
  { id: "g5-08", groupId: "g5", word: "scenery", meaning: "phong cảnh", note: "breathtaking scenery = enjoys nature" },
  { id: "g5-09", groupId: "g5", word: "picturesque", meaning: "đẹp như tranh", note: "picturesque park" },
  { id: "g5-10", groupId: "g5", word: "venue", meaning: "địa điểm tổ chức", note: "= location" },
  { id: "g5-11", groupId: "g5", word: "location", meaning: "vị trí, địa điểm", note: "= venue" },
  { id: "g5-12", groupId: "g5", word: "surroundings", meaning: "không gian xung quanh", note: "= atmosphere / environment" },
  { id: "g5-13", groupId: "g5", word: "nearby", meaning: "gần đó", note: "= surrounding areas" },
  { id: "g5-14", groupId: "g5", word: "packed", meaning: "chật cứng người", note: "packed buses = heavy traffic" },
  { id: "g5-15", groupId: "g5", word: "congested", meaning: "tắc nghẽn", note: "congested road" },
  { id: "g5-16", groupId: "g5", word: "rush hour", meaning: "giờ cao điểm", note: "buses are full = too busy" },
  { id: "g5-17", groupId: "g5", word: "sharp bends", meaning: "khúc cua gắt", note: "dangerous to rent a car" },
  { id: "g5-18", groupId: "g5", word: "time constraints", meaning: "hạn chế về thời gian", note: "bus routes few" },
  { id: "g5-19", groupId: "g5", word: "peaceful", meaning: "yên bình", note: "peaceful place to relax" },
  { id: "g5-20", groupId: "g5", word: "unwind", meaning: "thư giãn", note: "= relax" },
  { id: "g5-21", groupId: "g5", word: "recharge", meaning: "nạp lại năng lượng", note: "relax and recharge" },

  // [NHÓM 6: DANH TỪ ĐỜI SỐNG HAY LÀM TẮC CÂU]
  { id: "g6-01", groupId: "g6", word: "siblings", meaning: "anh chị em ruột", note: "= relatives" },
  { id: "g6-02", groupId: "g6", word: "cousins", meaning: "anh chị em họ", note: "family" },
  { id: "g6-03", groupId: "g6", word: "nieces", meaning: "cháu gái", note: "family" },
  { id: "g6-04", groupId: "g6", word: "colleagues", meaning: "đồng nghiệp", note: "eat with colleagues/friends" },
  { id: "g6-05", groupId: "g6", word: "residents", meaning: "cư dân", note: "local residents" },
  { id: "g6-06", groupId: "g6", word: "bandmates", meaning: "bạn cùng ban nhạc", note: "= old friends" },
  { id: "g6-07", groupId: "g6", word: "plumber", meaning: "thợ sửa ống nước", note: "= working with hands" },
  { id: "g6-08", groupId: "g6", word: "electrician", meaning: "thợ điện", note: "studied to become an electrician" },
  { id: "g6-09", groupId: "g6", word: "pipes", meaning: "ống nước", note: "measuring pipes / pipe leaks" },
  {
    id: "g6-10",
    groupId: "g6",
    word: "loosen / tighten screws",
    meaning: "vặn lỏng / siết chặt ốc vít",
    note: "= working with hands",
    acceptedAnswers: [
      "loosen/tighten screws",
      "loosen screws",
      "tighten screws",
    ],
  },
  { id: "g6-11", groupId: "g6", word: "physical labor", meaning: "lao động chân tay", note: "improves physical health" },
  { id: "g6-12", groupId: "g6", word: "variety", meaning: "sự đa dạng", note: "= wide range of / diverse" },
  { id: "g6-13", groupId: "g6", word: "diverse", meaning: "đa dạng", note: "= variety / wide range of" },
  { id: "g6-14", groupId: "g6", word: "recipes", meaning: "công thức nấu ăn", note: "learn new recipes" },
  { id: "g6-15", groupId: "g6", word: "ingredients", meaning: "nguyên liệu nấu ăn", note: "Bài Eating and cooking" },
  { id: "g6-16", groupId: "g6", word: "starter", meaning: "món khai vị", note: "= appetizers" },
  { id: "g6-17", groupId: "g6", word: "junk food", meaning: "đồ ăn vặt, đồ ăn nhanh", note: "Bài Eating and cooking" },
  { id: "g6-18", groupId: "g6", word: "decor", meaning: "phong cách trang trí", note: "appropriate decor" },
  { id: "g6-19", groupId: "g6", word: "souvenirs", meaning: "quà lưu niệm", note: "buying souvenirs" },
  { id: "g6-20", groupId: "g6", word: "department stores", meaning: "trung tâm thương mại", note: "shopping inside stores" },
  { id: "g6-21", groupId: "g6", word: "crayons", meaning: "bút màu", note: "drawing = arts" },
  { id: "g6-22", groupId: "g6", word: "folktales", meaning: "truyện dân gian", note: "storytelling" },
  { id: "g6-23", groupId: "g6", word: "jigsaw puzzles", meaning: "trò chơi xếp hình", note: "Bài Free time activity" },
  { id: "g6-24", groupId: "g6", word: "documentaries", meaning: "phim tài liệu", note: "expand knowledge" },
  { id: "g6-25", groupId: "g6", word: "reality TV", meaning: "truyền hình thực tế", note: "Bài Watching television" },
  { id: "g6-26", groupId: "g6", word: "donations", meaning: "tiền quyên góp", note: "= support charity with money" },
  { id: "g6-27", groupId: "g6", word: "charity", meaning: "từ thiện", note: "support charity work" },
  {
    id: "g6-28",
    groupId: "g6",
    word: "rubbish / trash",
    meaning: "rác thải",
    note: "clean up trash",
    acceptedAnswers: ["rubbish/trash", "rubbish", "trash"],
  },
  { id: "g6-29", groupId: "g6", word: "suitcase", meaning: "vali", note: "Bài Visit an island" },
  { id: "g6-30", groupId: "g6", word: "boots", meaning: "đôi ủng", note: "forgot to bring boots" },
  { id: "g6-31", groupId: "g6", word: "first attempt", meaning: "lần thử đầu tiên", note: "= after playing once" },
  { id: "g6-32", groupId: "g6", word: "glued to", meaning: "dán mắt vào", note: "glued to the window / TV" },
  { id: "g6-33", groupId: "g6", word: "pray for", meaning: "cầu mong", note: "= waited and hoped" },
  { id: "g6-34", groupId: "g6", word: "expand knowledge", meaning: "mở rộng kiến thức", note: "= get a lot of knowledge" },
  { id: "g6-35", groupId: "g6", word: "keep up to date", meaning: "cập nhật tin tức mới", note: "= update news" },
];

export const READING_PART4_QUICK_RULES: ReadingQuickRule[] = [
  {
    num: 1,
    title: "Chú ý mốc thời gian",
    description:
      "Tách rõ câu hỏi đang hỏi quá khứ (as a child / in the past / used to) hay hiện tại (now / today / nowadays / these days).",
  },
  {
    num: 2,
    title: "Đọc kỹ câu sau từ chuyển ý",
    description:
      "Câu chốt đáp án thường nằm ngay sau: However, Although, Despite, Though, Even though, Instead, Still.",
  },
  {
    num: 3,
    title: "Nhớ 2 cụm đổi nghĩa kinh điển",
    description: "Các cặp Paraphrase cực hay ra trong Reading Part 4:",
    highlights: [
      "working for free (làm không công) ↔ volunteer / didn't earn any money",
      "working with their hands (làm tay chân) ↔ plumber / measuring pipes / screws / tools",
    ],
  },
  {
    num: 4,
    title: "Cẩn thận bẫy nhắc lại từ khóa",
    description:
      'Có đoạn nhắc tới "park" hay "rain" nhưng ý chính là chê hoặc không bận tâm (didn\'t bother me at all). Phải nhìn động từ cảm xúc đi kèm.',
  },
  {
    num: 5,
    title: "Gặp mức độ trung tính",
    description:
      'Nếu gặp mô tả trung lập như "wasn\'t bad, wasn\'t good either" hoặc "nothing to write about" -> chốt ngay "average quality".',
  },
];
