CREATE TABLE subjects (
  id text PRIMARY KEY,
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
  subtitle text NOT NULL DEFAULT '',
  symbol text NOT NULL DEFAULT 'x',
  color text NOT NULL DEFAULT 'purple' CHECK (color IN ('purple', 'orange', 'green', 'blue')),
  time integer NOT NULL DEFAULT 10 CHECK (time BETWEEN 1 AND 240),
  theory jsonb NOT NULL DEFAULT '[]',
  example text NOT NULL DEFAULT '',
  published boolean NOT NULL DEFAULT false,
  position integer NOT NULL DEFAULT 0
);

CREATE TABLE questions (
  id text PRIMARY KEY,
  subject_id text NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  level integer NOT NULL CHECK (level BETWEEN 1 AND 3),
  text text NOT NULL CHECK (length(text) BETWEEN 1 AND 4000),
  options jsonb NOT NULL CHECK (jsonb_array_length(options) BETWEEN 2 AND 8),
  correct integer NOT NULL CHECK (correct BETWEEN 0 AND 7),
  explanation text NOT NULL DEFAULT '',
  published boolean NOT NULL DEFAULT false,
  CHECK (correct < jsonb_array_length(options))
);
CREATE INDEX questions_subject ON questions(subject_id);

CREATE TABLE assessments (
  id uuid PRIMARY KEY,
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 150),
  mode text NOT NULL CHECK (mode IN ('diagnostic', 'practice')),
  question_count integer NOT NULL CHECK (question_count BETWEEN 1 AND 100),
  minutes integer NOT NULL CHECK (minutes BETWEEN 1 AND 240),
  published boolean NOT NULL DEFAULT false,
  position integer NOT NULL DEFAULT 0,
  select_questions boolean NOT NULL DEFAULT false
);
CREATE TABLE assessment_subjects (
  assessment_id uuid NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
  subject_id text NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  PRIMARY KEY (assessment_id, subject_id)
);
CREATE TABLE assessment_questions (
  assessment_id uuid NOT NULL REFERENCES assessments(id) ON DELETE CASCADE,
  question_id text NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  PRIMARY KEY (assessment_id, question_id)
);
CREATE TABLE site_settings (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  data jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE profiles ALTER COLUMN mastery SET DEFAULT '{}';
ALTER TABLE profiles DROP CONSTRAINT profiles_goal_check;
ALTER TABLE profiles ADD CONSTRAINT profiles_goal_range CHECK (goal BETWEEN 1 AND 240);
ALTER TABLE quizzes ADD COLUMN assessment_id uuid REFERENCES assessments(id) ON DELETE SET NULL;
ALTER TABLE quizzes ADD COLUMN started_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE learning_sessions ADD COLUMN assessment_id uuid REFERENCES assessments(id) ON DELETE SET NULL;
ALTER TABLE learning_sessions ADD COLUMN duration_seconds integer;
CREATE INDEX learning_sessions_assessment ON learning_sessions(assessment_id);

INSERT INTO site_settings (data) VALUES ($settings${
  "name": "idrok",
  "tagline": "Har bir o‘quvchi uchun o‘z yo‘li.",
  "heroTitle": "O‘z sur’atingizda. O‘z yo‘lingizda.",
  "heroDescription": "Bilimingizga mos darslar va adaptiv mashqlar.",
  "registrationOpen": null,
  "dailyGoals": [
    10,
    15,
    20,
    30
  ],
  "levelNames": [
    "Boshlang‘ich",
    "O‘rta",
    "Yuqori"
  ],
  "correctXp": 10,
  "incorrectXp": 2,
  "masteryGain": 5,
  "masteryLoss": 3,
  "intermediateThreshold": 45,
  "advancedThreshold": 75
}$settings$::jsonb);

INSERT INTO subjects (id, name, subtitle, symbol, color, time, theory, example, published, position)
SELECT id, name, subtitle, symbol, color, time, theory, example, true, position
FROM jsonb_to_recordset($subjects$[
  {
    "id": "algebra",
    "name": "Chiziqli tenglamalar",
    "subtitle": "Algebra",
    "symbol": "x",
    "color": "purple",
    "time": 12,
    "theory": [
      "Tenglama — noma’lum qatnashgan tenglik. Uni yechish — tenglikni to‘g‘ri qiladigan qiymatni topish demakdir.",
      "Tenglikning ikkala tomoniga bir xil sonni qo‘shish yoki ayirish mumkin. Ikkala tomonni nolga teng bo‘lmagan bir xil songa bo‘lish ham tenglikni saqlaydi.",
      "ax + b = c (a ≠ 0) tenglamada avval b ni ayiramiz, keyin a ga bo‘lamiz: x = (c − b) / a."
    ],
    "example": "3x + 6 = 21  →  3x = 15  →  x = 5",
    "position": 0
  },
  {
    "id": "fractions",
    "name": "Kasrlar va foizlar",
    "subtitle": "Arifmetika",
    "symbol": "½",
    "color": "orange",
    "time": 10,
    "theory": [
      "Kasr butunning teng qismlarini ifodalaydi. Surati olingan qismlar soni, maxraji esa butun nechta teng qismga bo‘linganini ko‘rsatadi.",
      "Kasrlarni qo‘shish uchun ularni umumiy maxrajga keltiramiz. Kasrni kasrga ko‘paytirishda suratlar va maxrajlar o‘zaro ko‘paytiriladi.",
      "Bir foiz — sonning yuzdan bir qismi. Sonning p foizi: son × p / 100."
    ],
    "example": "80 ning 25%i = 80 × 25 / 100 = 20",
    "position": 1
  },
  {
    "id": "geometry",
    "name": "Shakllar va yuzalar",
    "subtitle": "Geometriya",
    "symbol": "△",
    "color": "green",
    "time": 15,
    "theory": [
      "Perimetr — shakl barcha tomonlarining uzunliklari yig‘indisi. To‘g‘ri to‘rtburchak uchun P = 2(a + b).",
      "To‘g‘ri to‘rtburchak yuzi S = ab. Uchburchak yuzi esa asos va unga tushirilgan balandlik ko‘paytmasining yarmi: S = ah / 2.",
      "To‘g‘ri burchakli uchburchakda katetlar kvadratlari yig‘indisi gipotenuza kvadratiga teng: a² + b² = c²."
    ],
    "example": "a = 3, b = 4  →  c² = 9 + 16 = 25  →  c = 5",
    "position": 2
  },
  {
    "id": "functions",
    "name": "Funksiyalar olami",
    "subtitle": "Matematik analizga kirish",
    "symbol": "ƒ",
    "color": "blue",
    "time": 12,
    "theory": [
      "Funksiya — har bir ruxsat etilgan x qiymatiga yagona y qiymatini mos qo‘yuvchi qoida. y = f(x) deb yoziladi.",
      "Funksiya qiymatini topish uchun x o‘rniga berilgan sonni qo‘yamiz. Masalan, f(x) = 2x + 1 bo‘lsa, f(3) = 7.",
      "y = kx + b chiziqli funksiyaning grafigi to‘g‘ri chiziq. k > 0 bo‘lsa o‘sadi, k < 0 bo‘lsa kamayadi. k = 0 bo‘lsa funksiya o‘zgarmas."
    ],
    "example": "f(x) = 3x − 2  →  f(4) = 3 × 4 − 2 = 10",
    "position": 3
  }
]$subjects$::jsonb)
AS item(id text, name text, subtitle text, symbol text, color text, time integer, theory jsonb, example text, position integer);

INSERT INTO questions (id, subject_id, level, text, options, correct, explanation, published)
SELECT id, topic, level, text, options, correct, explanation, true
FROM jsonb_to_recordset($questions$[
  {
    "id": "algebra-1-0",
    "topic": "algebra",
    "level": 1,
    "text": "x + 4 = 10. x ni toping.",
    "options": [
      "6",
      "5",
      "10",
      "14"
    ],
    "correct": 0,
    "explanation": "Ikkala tomondan 4 ni ayiramiz: x = 10 − 4 = 6."
  },
  {
    "id": "algebra-2-1",
    "topic": "algebra",
    "level": 2,
    "text": "3x − 1 = 5. x ni toping.",
    "options": [
      "3",
      "2",
      "4",
      "1"
    ],
    "correct": 1,
    "explanation": "Ikkala tomonga 1 ni qo‘shamiz va 3 ga bo‘lamiz: x = 2."
  },
  {
    "id": "algebra-3-2",
    "topic": "algebra",
    "level": 3,
    "text": "3(x − 2) = 1x + 2. x ni toping.",
    "options": [
      "5",
      "4",
      "2",
      "3"
    ],
    "correct": 1,
    "explanation": "Qavsni ochamiz: 3x − 6 = 1x + 2. Demak, 2x = 8 va x = 4."
  },
  {
    "id": "fractions-1-3",
    "topic": "fractions",
    "level": 1,
    "text": "40 sonining 25 foizi nechaga teng?",
    "options": [
      "30",
      "5",
      "10",
      "20"
    ],
    "correct": 2,
    "explanation": "25% — to‘rtdan bir qism. 40 ÷ 4 = 10."
  },
  {
    "id": "fractions-2-4",
    "topic": "fractions",
    "level": 2,
    "text": "1/6 + 1/3 yig‘indisini toping.",
    "options": [
      "2/9",
      "2/6",
      "3/6",
      "3/9"
    ],
    "correct": 2,
    "explanation": "1/3 = 2/6. Shuning uchun 1/6 + 2/6 = 3/6."
  },
  {
    "id": "fractions-3-5",
    "topic": "fractions",
    "level": 3,
    "text": "100 ming so‘mlik mahsulot 20% arzonlashib, so‘ng yangi narxi 25% oshdi. Yakuniy narx qancha?",
    "options": [
      "80 ming",
      "125 ming",
      "100 ming",
      "105 ming"
    ],
    "correct": 2,
    "explanation": "100 × 0,8 × 1,25 = 100 ming so‘m. Foizlar har safar o‘sha paytdagi narxdan hisoblanadi."
  },
  {
    "id": "geometry-1-6",
    "topic": "geometry",
    "level": 1,
    "text": "Tomonlari 3 va 5 sm bo‘lgan to‘g‘ri to‘rtburchak yuzini toping.",
    "options": [
      "8 sm²",
      "20 sm²",
      "15 sm²",
      "16 sm²"
    ],
    "correct": 2,
    "explanation": "S = a × b = 3 × 5 = 15 sm²."
  },
  {
    "id": "geometry-2-7",
    "topic": "geometry",
    "level": 2,
    "text": "Uchburchak asosi 6 sm, shu asosga balandligi 5 sm. Uning yuzi qancha?",
    "options": [
      "10 sm²",
      "30 sm²",
      "15 sm²",
      "11 sm²"
    ],
    "correct": 2,
    "explanation": "S = ah/2 = (6 × 5)/2 = 15 sm²."
  },
  {
    "id": "geometry-3-8",
    "topic": "geometry",
    "level": 3,
    "text": "To‘g‘ri burchakli uchburchak katetlari 3 va 4 sm. Gipotenuzasi qancha?",
    "options": [
      "7 sm",
      "6 sm",
      "5 sm",
      "25 sm"
    ],
    "correct": 2,
    "explanation": "Pifagor teoremasi: c² = 3² + 4² = 25. Demak, c = 5 sm."
  },
  {
    "id": "functions-1-9",
    "topic": "functions",
    "level": 1,
    "text": "f(x) = 2x + 1. f(2) ni hisoblang.",
    "options": [
      "3",
      "4",
      "6",
      "5"
    ],
    "correct": 3,
    "explanation": "x o‘rniga 2 qo‘yamiz: f(2) = 2 × 2 + 1 = 5."
  },
  {
    "id": "functions-2-10",
    "topic": "functions",
    "level": 2,
    "text": "f(x) = 2x − 1. f(x) = 5 bo‘lsa, x qancha?",
    "options": [
      "3",
      "4",
      "1",
      "2"
    ],
    "correct": 0,
    "explanation": "2x − 1 = 5, ya’ni 2x = 6. Demak, x = 3."
  },
  {
    "id": "functions-3-11",
    "topic": "functions",
    "level": 3,
    "text": "f(x) = x² − 2x + 3. Funksiyaning eng kichik qiymati qancha?",
    "options": [
      "2",
      "4",
      "3",
      "0"
    ],
    "correct": 0,
    "explanation": "To‘liq kvadrat ajratamiz: f(x) = (x − 1)² + 2. Kvadrat manfiy emas, shuning uchun minimum 2; u x = 1 da erishiladi."
  },
  {
    "id": "algebra-1-12",
    "topic": "algebra",
    "level": 1,
    "text": "x + 5 = 13. x ni toping.",
    "options": [
      "8",
      "7",
      "13",
      "18"
    ],
    "correct": 0,
    "explanation": "Ikkala tomondan 5 ni ayiramiz: x = 13 − 5 = 8."
  },
  {
    "id": "algebra-2-13",
    "topic": "algebra",
    "level": 2,
    "text": "4x − 2 = 10. x ni toping.",
    "options": [
      "4",
      "3",
      "5",
      "2"
    ],
    "correct": 1,
    "explanation": "Ikkala tomonga 2 ni qo‘shamiz va 4 ga bo‘lamiz: x = 3."
  },
  {
    "id": "algebra-3-14",
    "topic": "algebra",
    "level": 3,
    "text": "4(x − 2) = 2x + 4. x ni toping.",
    "options": [
      "7",
      "6",
      "3",
      "5"
    ],
    "correct": 1,
    "explanation": "Qavsni ochamiz: 4x − 8 = 2x + 4. Demak, 2x = 12 va x = 6."
  },
  {
    "id": "fractions-1-15",
    "topic": "fractions",
    "level": 1,
    "text": "80 sonining 25 foizi nechaga teng?",
    "options": [
      "60",
      "10",
      "20",
      "40"
    ],
    "correct": 2,
    "explanation": "25% — to‘rtdan bir qism. 80 ÷ 4 = 20."
  },
  {
    "id": "fractions-2-16",
    "topic": "fractions",
    "level": 2,
    "text": "2/6 + 1/3 yig‘indisini toping.",
    "options": [
      "3/9",
      "3/6",
      "4/6",
      "4/9"
    ],
    "correct": 2,
    "explanation": "1/3 = 2/6. Shuning uchun 2/6 + 2/6 = 4/6."
  },
  {
    "id": "fractions-3-17",
    "topic": "fractions",
    "level": 3,
    "text": "200 ming so‘mlik mahsulot 20% arzonlashib, so‘ng yangi narxi 25% oshdi. Yakuniy narx qancha?",
    "options": [
      "160 ming",
      "250 ming",
      "200 ming",
      "210 ming"
    ],
    "correct": 2,
    "explanation": "200 × 0,8 × 1,25 = 200 ming so‘m. Foizlar har safar o‘sha paytdagi narxdan hisoblanadi."
  },
  {
    "id": "geometry-1-18",
    "topic": "geometry",
    "level": 1,
    "text": "Tomonlari 4 va 6 sm bo‘lgan to‘g‘ri to‘rtburchak yuzini toping.",
    "options": [
      "10 sm²",
      "30 sm²",
      "24 sm²",
      "20 sm²"
    ],
    "correct": 2,
    "explanation": "S = a × b = 4 × 6 = 24 sm²."
  },
  {
    "id": "geometry-2-19",
    "topic": "geometry",
    "level": 2,
    "text": "Uchburchak asosi 8 sm, shu asosga balandligi 5 sm. Uning yuzi qancha?",
    "options": [
      "15 sm²",
      "40 sm²",
      "20 sm²",
      "13 sm²"
    ],
    "correct": 2,
    "explanation": "S = ah/2 = (8 × 5)/2 = 20 sm²."
  },
  {
    "id": "geometry-3-20",
    "topic": "geometry",
    "level": 3,
    "text": "To‘g‘ri burchakli uchburchak katetlari 6 va 8 sm. Gipotenuzasi qancha?",
    "options": [
      "14 sm",
      "12 sm",
      "10 sm",
      "50 sm"
    ],
    "correct": 2,
    "explanation": "Pifagor teoremasi: c² = 6² + 8² = 100. Demak, c = 10 sm."
  },
  {
    "id": "functions-1-21",
    "topic": "functions",
    "level": 1,
    "text": "f(x) = 2x + 2. f(3) ni hisoblang.",
    "options": [
      "5",
      "7",
      "10",
      "8"
    ],
    "correct": 3,
    "explanation": "x o‘rniga 3 qo‘yamiz: f(3) = 2 × 3 + 2 = 8."
  },
  {
    "id": "functions-2-22",
    "topic": "functions",
    "level": 2,
    "text": "f(x) = 3x − 2. f(x) = 7 bo‘lsa, x qancha?",
    "options": [
      "3",
      "4",
      "1",
      "2"
    ],
    "correct": 0,
    "explanation": "3x − 2 = 7, ya’ni 3x = 9. Demak, x = 3."
  },
  {
    "id": "functions-3-23",
    "topic": "functions",
    "level": 3,
    "text": "f(x) = x² − 4x + 6. Funksiyaning eng kichik qiymati qancha?",
    "options": [
      "2",
      "5",
      "6",
      "0"
    ],
    "correct": 0,
    "explanation": "To‘liq kvadrat ajratamiz: f(x) = (x − 2)² + 2. Kvadrat manfiy emas, shuning uchun minimum 2; u x = 2 da erishiladi."
  },
  {
    "id": "algebra-1-24",
    "topic": "algebra",
    "level": 1,
    "text": "x + 6 = 16. x ni toping.",
    "options": [
      "10",
      "9",
      "16",
      "22"
    ],
    "correct": 0,
    "explanation": "Ikkala tomondan 6 ni ayiramiz: x = 16 − 6 = 10."
  },
  {
    "id": "algebra-2-25",
    "topic": "algebra",
    "level": 2,
    "text": "5x − 3 = 17. x ni toping.",
    "options": [
      "5",
      "4",
      "6",
      "3"
    ],
    "correct": 1,
    "explanation": "Ikkala tomonga 3 ni qo‘shamiz va 5 ga bo‘lamiz: x = 4."
  },
  {
    "id": "algebra-3-26",
    "topic": "algebra",
    "level": 3,
    "text": "5(x − 2) = 3x + 6. x ni toping.",
    "options": [
      "9",
      "8",
      "4",
      "7"
    ],
    "correct": 1,
    "explanation": "Qavsni ochamiz: 5x − 10 = 3x + 6. Demak, 2x = 16 va x = 8."
  },
  {
    "id": "fractions-1-27",
    "topic": "fractions",
    "level": 1,
    "text": "120 sonining 25 foizi nechaga teng?",
    "options": [
      "90",
      "15",
      "30",
      "60"
    ],
    "correct": 2,
    "explanation": "25% — to‘rtdan bir qism. 120 ÷ 4 = 30."
  },
  {
    "id": "fractions-2-28",
    "topic": "fractions",
    "level": 2,
    "text": "3/6 + 1/3 yig‘indisini toping.",
    "options": [
      "4/9",
      "4/6",
      "5/6",
      "5/9"
    ],
    "correct": 2,
    "explanation": "1/3 = 2/6. Shuning uchun 3/6 + 2/6 = 5/6."
  },
  {
    "id": "fractions-3-29",
    "topic": "fractions",
    "level": 3,
    "text": "300 ming so‘mlik mahsulot 20% arzonlashib, so‘ng yangi narxi 25% oshdi. Yakuniy narx qancha?",
    "options": [
      "240 ming",
      "375 ming",
      "300 ming",
      "315 ming"
    ],
    "correct": 2,
    "explanation": "300 × 0,8 × 1,25 = 300 ming so‘m. Foizlar har safar o‘sha paytdagi narxdan hisoblanadi."
  },
  {
    "id": "geometry-1-30",
    "topic": "geometry",
    "level": 1,
    "text": "Tomonlari 5 va 7 sm bo‘lgan to‘g‘ri to‘rtburchak yuzini toping.",
    "options": [
      "12 sm²",
      "42 sm²",
      "35 sm²",
      "24 sm²"
    ],
    "correct": 2,
    "explanation": "S = a × b = 5 × 7 = 35 sm²."
  },
  {
    "id": "geometry-2-31",
    "topic": "geometry",
    "level": 2,
    "text": "Uchburchak asosi 10 sm, shu asosga balandligi 5 sm. Uning yuzi qancha?",
    "options": [
      "20 sm²",
      "50 sm²",
      "25 sm²",
      "15 sm²"
    ],
    "correct": 2,
    "explanation": "S = ah/2 = (10 × 5)/2 = 25 sm²."
  },
  {
    "id": "geometry-3-32",
    "topic": "geometry",
    "level": 3,
    "text": "To‘g‘ri burchakli uchburchak katetlari 9 va 12 sm. Gipotenuzasi qancha?",
    "options": [
      "21 sm",
      "18 sm",
      "15 sm",
      "75 sm"
    ],
    "correct": 2,
    "explanation": "Pifagor teoremasi: c² = 9² + 12² = 225. Demak, c = 15 sm."
  },
  {
    "id": "functions-1-33",
    "topic": "functions",
    "level": 1,
    "text": "f(x) = 2x + 3. f(4) ni hisoblang.",
    "options": [
      "7",
      "10",
      "14",
      "11"
    ],
    "correct": 3,
    "explanation": "x o‘rniga 4 qo‘yamiz: f(4) = 2 × 4 + 3 = 11."
  },
  {
    "id": "functions-2-34",
    "topic": "functions",
    "level": 2,
    "text": "f(x) = 4x − 3. f(x) = 9 bo‘lsa, x qancha?",
    "options": [
      "3",
      "4",
      "1",
      "2"
    ],
    "correct": 0,
    "explanation": "4x − 3 = 9, ya’ni 4x = 12. Demak, x = 3."
  },
  {
    "id": "functions-3-35",
    "topic": "functions",
    "level": 3,
    "text": "f(x) = x² − 6x + 11. Funksiyaning eng kichik qiymati qancha?",
    "options": [
      "2",
      "6",
      "11",
      "0"
    ],
    "correct": 0,
    "explanation": "To‘liq kvadrat ajratamiz: f(x) = (x − 3)² + 2. Kvadrat manfiy emas, shuning uchun minimum 2; u x = 3 da erishiladi."
  },
  {
    "id": "algebra-1-36",
    "topic": "algebra",
    "level": 1,
    "text": "x + 7 = 19. x ni toping.",
    "options": [
      "12",
      "11",
      "19",
      "26"
    ],
    "correct": 0,
    "explanation": "Ikkala tomondan 7 ni ayiramiz: x = 19 − 7 = 12."
  },
  {
    "id": "algebra-2-37",
    "topic": "algebra",
    "level": 2,
    "text": "6x − 4 = 26. x ni toping.",
    "options": [
      "6",
      "5",
      "7",
      "4"
    ],
    "correct": 1,
    "explanation": "Ikkala tomonga 4 ni qo‘shamiz va 6 ga bo‘lamiz: x = 5."
  },
  {
    "id": "algebra-3-38",
    "topic": "algebra",
    "level": 3,
    "text": "6(x − 2) = 4x + 8. x ni toping.",
    "options": [
      "11",
      "10",
      "5",
      "9"
    ],
    "correct": 1,
    "explanation": "Qavsni ochamiz: 6x − 12 = 4x + 8. Demak, 2x = 20 va x = 10."
  },
  {
    "id": "fractions-1-39",
    "topic": "fractions",
    "level": 1,
    "text": "160 sonining 25 foizi nechaga teng?",
    "options": [
      "120",
      "20",
      "40",
      "80"
    ],
    "correct": 2,
    "explanation": "25% — to‘rtdan bir qism. 160 ÷ 4 = 40."
  },
  {
    "id": "fractions-2-40",
    "topic": "fractions",
    "level": 2,
    "text": "4/6 + 1/3 yig‘indisini toping.",
    "options": [
      "5/9",
      "5/6",
      "6/6",
      "6/9"
    ],
    "correct": 2,
    "explanation": "1/3 = 2/6. Shuning uchun 4/6 + 2/6 = 6/6."
  },
  {
    "id": "fractions-3-41",
    "topic": "fractions",
    "level": 3,
    "text": "400 ming so‘mlik mahsulot 20% arzonlashib, so‘ng yangi narxi 25% oshdi. Yakuniy narx qancha?",
    "options": [
      "320 ming",
      "500 ming",
      "400 ming",
      "420 ming"
    ],
    "correct": 2,
    "explanation": "400 × 0,8 × 1,25 = 400 ming so‘m. Foizlar har safar o‘sha paytdagi narxdan hisoblanadi."
  },
  {
    "id": "geometry-1-42",
    "topic": "geometry",
    "level": 1,
    "text": "Tomonlari 6 va 8 sm bo‘lgan to‘g‘ri to‘rtburchak yuzini toping.",
    "options": [
      "14 sm²",
      "56 sm²",
      "48 sm²",
      "28 sm²"
    ],
    "correct": 2,
    "explanation": "S = a × b = 6 × 8 = 48 sm²."
  },
  {
    "id": "geometry-2-43",
    "topic": "geometry",
    "level": 2,
    "text": "Uchburchak asosi 12 sm, shu asosga balandligi 5 sm. Uning yuzi qancha?",
    "options": [
      "25 sm²",
      "60 sm²",
      "30 sm²",
      "17 sm²"
    ],
    "correct": 2,
    "explanation": "S = ah/2 = (12 × 5)/2 = 30 sm²."
  },
  {
    "id": "geometry-3-44",
    "topic": "geometry",
    "level": 3,
    "text": "To‘g‘ri burchakli uchburchak katetlari 12 va 16 sm. Gipotenuzasi qancha?",
    "options": [
      "28 sm",
      "24 sm",
      "20 sm",
      "100 sm"
    ],
    "correct": 2,
    "explanation": "Pifagor teoremasi: c² = 12² + 16² = 400. Demak, c = 20 sm."
  },
  {
    "id": "functions-1-45",
    "topic": "functions",
    "level": 1,
    "text": "f(x) = 2x + 4. f(5) ni hisoblang.",
    "options": [
      "9",
      "13",
      "18",
      "14"
    ],
    "correct": 3,
    "explanation": "x o‘rniga 5 qo‘yamiz: f(5) = 2 × 5 + 4 = 14."
  },
  {
    "id": "functions-2-46",
    "topic": "functions",
    "level": 2,
    "text": "f(x) = 5x − 4. f(x) = 11 bo‘lsa, x qancha?",
    "options": [
      "3",
      "4",
      "1",
      "2"
    ],
    "correct": 0,
    "explanation": "5x − 4 = 11, ya’ni 5x = 15. Demak, x = 3."
  },
  {
    "id": "functions-3-47",
    "topic": "functions",
    "level": 3,
    "text": "f(x) = x² − 8x + 18. Funksiyaning eng kichik qiymati qancha?",
    "options": [
      "2",
      "7",
      "18",
      "0"
    ],
    "correct": 0,
    "explanation": "To‘liq kvadrat ajratamiz: f(x) = (x − 4)² + 2. Kvadrat manfiy emas, shuning uchun minimum 2; u x = 4 da erishiladi."
  },
  {
    "id": "algebra-1-48",
    "topic": "algebra",
    "level": 1,
    "text": "x + 8 = 22. x ni toping.",
    "options": [
      "14",
      "13",
      "22",
      "30"
    ],
    "correct": 0,
    "explanation": "Ikkala tomondan 8 ni ayiramiz: x = 22 − 8 = 14."
  },
  {
    "id": "algebra-2-49",
    "topic": "algebra",
    "level": 2,
    "text": "7x − 5 = 37. x ni toping.",
    "options": [
      "7",
      "6",
      "8",
      "5"
    ],
    "correct": 1,
    "explanation": "Ikkala tomonga 5 ni qo‘shamiz va 7 ga bo‘lamiz: x = 6."
  },
  {
    "id": "algebra-3-50",
    "topic": "algebra",
    "level": 3,
    "text": "7(x − 2) = 5x + 10. x ni toping.",
    "options": [
      "13",
      "12",
      "6",
      "11"
    ],
    "correct": 1,
    "explanation": "Qavsni ochamiz: 7x − 14 = 5x + 10. Demak, 2x = 24 va x = 12."
  },
  {
    "id": "fractions-1-51",
    "topic": "fractions",
    "level": 1,
    "text": "200 sonining 25 foizi nechaga teng?",
    "options": [
      "150",
      "25",
      "50",
      "100"
    ],
    "correct": 2,
    "explanation": "25% — to‘rtdan bir qism. 200 ÷ 4 = 50."
  },
  {
    "id": "fractions-2-52",
    "topic": "fractions",
    "level": 2,
    "text": "5/6 + 1/3 yig‘indisini toping.",
    "options": [
      "6/9",
      "6/6",
      "7/6",
      "7/9"
    ],
    "correct": 2,
    "explanation": "1/3 = 2/6. Shuning uchun 5/6 + 2/6 = 7/6."
  },
  {
    "id": "fractions-3-53",
    "topic": "fractions",
    "level": 3,
    "text": "500 ming so‘mlik mahsulot 20% arzonlashib, so‘ng yangi narxi 25% oshdi. Yakuniy narx qancha?",
    "options": [
      "400 ming",
      "625 ming",
      "500 ming",
      "525 ming"
    ],
    "correct": 2,
    "explanation": "500 × 0,8 × 1,25 = 500 ming so‘m. Foizlar har safar o‘sha paytdagi narxdan hisoblanadi."
  },
  {
    "id": "geometry-1-54",
    "topic": "geometry",
    "level": 1,
    "text": "Tomonlari 7 va 9 sm bo‘lgan to‘g‘ri to‘rtburchak yuzini toping.",
    "options": [
      "16 sm²",
      "72 sm²",
      "63 sm²",
      "32 sm²"
    ],
    "correct": 2,
    "explanation": "S = a × b = 7 × 9 = 63 sm²."
  },
  {
    "id": "geometry-2-55",
    "topic": "geometry",
    "level": 2,
    "text": "Uchburchak asosi 14 sm, shu asosga balandligi 5 sm. Uning yuzi qancha?",
    "options": [
      "30 sm²",
      "70 sm²",
      "35 sm²",
      "19 sm²"
    ],
    "correct": 2,
    "explanation": "S = ah/2 = (14 × 5)/2 = 35 sm²."
  },
  {
    "id": "geometry-3-56",
    "topic": "geometry",
    "level": 3,
    "text": "To‘g‘ri burchakli uchburchak katetlari 15 va 20 sm. Gipotenuzasi qancha?",
    "options": [
      "35 sm",
      "30 sm",
      "25 sm",
      "125 sm"
    ],
    "correct": 2,
    "explanation": "Pifagor teoremasi: c² = 15² + 20² = 625. Demak, c = 25 sm."
  },
  {
    "id": "functions-1-57",
    "topic": "functions",
    "level": 1,
    "text": "f(x) = 2x + 5. f(6) ni hisoblang.",
    "options": [
      "11",
      "16",
      "22",
      "17"
    ],
    "correct": 3,
    "explanation": "x o‘rniga 6 qo‘yamiz: f(6) = 2 × 6 + 5 = 17."
  },
  {
    "id": "functions-2-58",
    "topic": "functions",
    "level": 2,
    "text": "f(x) = 6x − 5. f(x) = 13 bo‘lsa, x qancha?",
    "options": [
      "3",
      "4",
      "1",
      "2"
    ],
    "correct": 0,
    "explanation": "6x − 5 = 13, ya’ni 6x = 18. Demak, x = 3."
  },
  {
    "id": "functions-3-59",
    "topic": "functions",
    "level": 3,
    "text": "f(x) = x² − 10x + 27. Funksiyaning eng kichik qiymati qancha?",
    "options": [
      "2",
      "8",
      "27",
      "0"
    ],
    "correct": 0,
    "explanation": "To‘liq kvadrat ajratamiz: f(x) = (x − 5)² + 2. Kvadrat manfiy emas, shuning uchun minimum 2; u x = 5 da erishiladi."
  },
  {
    "id": "algebra-1-60",
    "topic": "algebra",
    "level": 1,
    "text": "x + 9 = 25. x ni toping.",
    "options": [
      "16",
      "15",
      "25",
      "34"
    ],
    "correct": 0,
    "explanation": "Ikkala tomondan 9 ni ayiramiz: x = 25 − 9 = 16."
  },
  {
    "id": "algebra-2-61",
    "topic": "algebra",
    "level": 2,
    "text": "8x − 6 = 50. x ni toping.",
    "options": [
      "8",
      "7",
      "9",
      "6"
    ],
    "correct": 1,
    "explanation": "Ikkala tomonga 6 ni qo‘shamiz va 8 ga bo‘lamiz: x = 7."
  },
  {
    "id": "algebra-3-62",
    "topic": "algebra",
    "level": 3,
    "text": "8(x − 2) = 6x + 12. x ni toping.",
    "options": [
      "15",
      "14",
      "7",
      "13"
    ],
    "correct": 1,
    "explanation": "Qavsni ochamiz: 8x − 16 = 6x + 12. Demak, 2x = 28 va x = 14."
  },
  {
    "id": "fractions-1-63",
    "topic": "fractions",
    "level": 1,
    "text": "240 sonining 25 foizi nechaga teng?",
    "options": [
      "180",
      "30",
      "60",
      "120"
    ],
    "correct": 2,
    "explanation": "25% — to‘rtdan bir qism. 240 ÷ 4 = 60."
  },
  {
    "id": "fractions-2-64",
    "topic": "fractions",
    "level": 2,
    "text": "6/6 + 1/3 yig‘indisini toping.",
    "options": [
      "7/9",
      "7/6",
      "8/6",
      "8/9"
    ],
    "correct": 2,
    "explanation": "1/3 = 2/6. Shuning uchun 6/6 + 2/6 = 8/6."
  },
  {
    "id": "fractions-3-65",
    "topic": "fractions",
    "level": 3,
    "text": "600 ming so‘mlik mahsulot 20% arzonlashib, so‘ng yangi narxi 25% oshdi. Yakuniy narx qancha?",
    "options": [
      "480 ming",
      "750 ming",
      "600 ming",
      "630 ming"
    ],
    "correct": 2,
    "explanation": "600 × 0,8 × 1,25 = 600 ming so‘m. Foizlar har safar o‘sha paytdagi narxdan hisoblanadi."
  },
  {
    "id": "geometry-1-66",
    "topic": "geometry",
    "level": 1,
    "text": "Tomonlari 8 va 10 sm bo‘lgan to‘g‘ri to‘rtburchak yuzini toping.",
    "options": [
      "18 sm²",
      "90 sm²",
      "80 sm²",
      "36 sm²"
    ],
    "correct": 2,
    "explanation": "S = a × b = 8 × 10 = 80 sm²."
  },
  {
    "id": "geometry-2-67",
    "topic": "geometry",
    "level": 2,
    "text": "Uchburchak asosi 16 sm, shu asosga balandligi 5 sm. Uning yuzi qancha?",
    "options": [
      "35 sm²",
      "80 sm²",
      "40 sm²",
      "21 sm²"
    ],
    "correct": 2,
    "explanation": "S = ah/2 = (16 × 5)/2 = 40 sm²."
  },
  {
    "id": "geometry-3-68",
    "topic": "geometry",
    "level": 3,
    "text": "To‘g‘ri burchakli uchburchak katetlari 18 va 24 sm. Gipotenuzasi qancha?",
    "options": [
      "42 sm",
      "36 sm",
      "30 sm",
      "150 sm"
    ],
    "correct": 2,
    "explanation": "Pifagor teoremasi: c² = 18² + 24² = 900. Demak, c = 30 sm."
  },
  {
    "id": "functions-1-69",
    "topic": "functions",
    "level": 1,
    "text": "f(x) = 2x + 6. f(7) ni hisoblang.",
    "options": [
      "13",
      "19",
      "26",
      "20"
    ],
    "correct": 3,
    "explanation": "x o‘rniga 7 qo‘yamiz: f(7) = 2 × 7 + 6 = 20."
  },
  {
    "id": "functions-2-70",
    "topic": "functions",
    "level": 2,
    "text": "f(x) = 7x − 6. f(x) = 15 bo‘lsa, x qancha?",
    "options": [
      "3",
      "4",
      "1",
      "2"
    ],
    "correct": 0,
    "explanation": "7x − 6 = 15, ya’ni 7x = 21. Demak, x = 3."
  },
  {
    "id": "functions-3-71",
    "topic": "functions",
    "level": 3,
    "text": "f(x) = x² − 12x + 38. Funksiyaning eng kichik qiymati qancha?",
    "options": [
      "2",
      "9",
      "38",
      "0"
    ],
    "correct": 0,
    "explanation": "To‘liq kvadrat ajratamiz: f(x) = (x − 6)² + 2. Kvadrat manfiy emas, shuning uchun minimum 2; u x = 6 da erishiladi."
  }
]$questions$::jsonb)
AS item(id text, topic text, level integer, text text, options jsonb, correct integer, explanation text);

INSERT INTO assessments (id, name, mode, question_count, minutes, published, position)
VALUES ('00000000-0000-4000-8000-000000000001', 'Boshlang‘ich diagnostika', 'diagnostic', 8, 5, true, 0);
INSERT INTO assessment_subjects VALUES ('00000000-0000-4000-8000-000000000001', 'algebra');
INSERT INTO assessments (id, name, mode, question_count, minutes, published, position)
VALUES ('00000000-0000-4000-8000-000000000002', 'Chiziqli tenglamalar', 'practice', 6, 4, true, 1);
INSERT INTO assessment_subjects VALUES ('00000000-0000-4000-8000-000000000002', 'algebra');
INSERT INTO assessment_subjects VALUES ('00000000-0000-4000-8000-000000000001', 'fractions');
INSERT INTO assessments (id, name, mode, question_count, minutes, published, position)
VALUES ('00000000-0000-4000-8000-000000000003', 'Kasrlar va foizlar', 'practice', 6, 4, true, 2);
INSERT INTO assessment_subjects VALUES ('00000000-0000-4000-8000-000000000003', 'fractions');
INSERT INTO assessment_subjects VALUES ('00000000-0000-4000-8000-000000000001', 'geometry');
INSERT INTO assessments (id, name, mode, question_count, minutes, published, position)
VALUES ('00000000-0000-4000-8000-000000000004', 'Shakllar va yuzalar', 'practice', 6, 4, true, 3);
INSERT INTO assessment_subjects VALUES ('00000000-0000-4000-8000-000000000004', 'geometry');
INSERT INTO assessment_subjects VALUES ('00000000-0000-4000-8000-000000000001', 'functions');
INSERT INTO assessments (id, name, mode, question_count, minutes, published, position)
VALUES ('00000000-0000-4000-8000-000000000005', 'Funksiyalar olami', 'practice', 6, 4, true, 4);
INSERT INTO assessment_subjects VALUES ('00000000-0000-4000-8000-000000000005', 'functions');
