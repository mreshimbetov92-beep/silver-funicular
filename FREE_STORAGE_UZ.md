# Idrok 3.6.1: Render Free + Turso Free

Bu kod bepul tashqi **libSQL** bazasiga ulanishga tayyor. Hozirgi saytdagi
ma’lumotlar avtomatik ko‘chirilgan degani emas. Turso hisobi, bazasi va server
tokeni sozlanib, ko‘chirish tekshirilgachgina yangi versiya ishga tushiriladi.

## Nima saqlanadi

Turso rejimida `users`, `sessions`, `states`, `files`, `works`, test o‘yinlari,
faoliyat tarixi, o‘qituvchi kodlari va talaba biriktirishlari tashqi bazada
saqlanadi. PDF va boshqa fayllarning baytlari ham `files` jadvalida turadi.
Render qayta yaratilganda bu baza serverning vaqtinchalik diskiga bog‘liq emas.

`TURSO_DATABASE_URL` yoki `TURSO_AUTH_TOKEN` noto‘g‘ri/yetishmayotgan bo‘lsa,
server lokal bo‘sh bazaga o‘tmaydi. `IDROK_REQUIRE_REMOTE_DB=1` ikkala sozlama
ham unutilgan holatda ham ishga tushirishni to‘xtatadi. Token faqat serverda
saqlanadi; `VITE_` prefiksli o‘zgaruvchiga yoki GitHub kodiga yozilmaydi.

## Bepul tarif va amaliy cheklovlar

2026-12-07 kuni rasmiy tarifda Turso Free: $0/oy, jami 5 GB baza,
oyiga 500 million qator o‘qish va 10 million qator yozish. Karta talab qilinmaydi.
Pullik tarif yoki qo‘shimcha sarf uchun to‘lov yoqilmasin. Limitlar tugasa xizmat
cheklanishi mumkin. Amaldagi tarifni ulash vaqtida yana tekshiring:
https://turso.tech/pricing

Ilovadagi umumiy fayl limiti 2048 MB; bitta foydalanuvchi 100 MB, bitta fayl
20 MB. Bu qiymatlar bazaning umumiy hajmini o‘lchaydigan hisoblagich emas:
baza matnlari, indekslar va xizmatning alohida so‘rov limitlari ham bor.
Render Free serverining uyqudan uyg‘onish kechikishi saqlanadi.

Hozirgi sinxron SQLite kodiga mos `libsql` drayveri ishlatilgan. Tarmoq
so‘rovlari serverdagi boshqa so‘rovlarni kutdirishi mumkin; bazani serverga
yaqin hududda tanlash va haqiqiy sinf yuklamasida sinash kerak. Bu o‘zgarish
cheksiz tezlik yoki uzluksiz ishlash kafolati emas.

## Mavjud hisoblarni saqlab ko‘chirish

1. **Eski serverni qayta ishga tushirmang.** Avval uning to‘liq SQLite
   bazasiga kirish va zaxira olish yo‘lini ta’minlang. Render Free’da Shell
   yo‘q. Ishlayotgan eski 3.4 versiyada to‘liq baza eksporti yo‘q bo‘lsa,
   ushbu yangi skriptni deploy qilish eski vaqtinchalik bazani saqlab qolmaydi.
2. Eski server bazasi ochiq turgan ishonchli muhitda Node 24 bilan:

   ```sh
   npm run storage -- snapshot /path/to/data/idrok.sqlite /secure/path/idrok-backup.sqlite
   ```

   Skript WAL’dagi yozuvlarni ham oladigan SQLite Backup API’dan foydalanadi.
   Faqat `.sqlite` faylini oddiy nusxalash yetarli emas. Zaxira 0600 ruxsat
   bilan yaratiladi va mavjud fayl ustiga yozilmaydi. Unda parol xeshlari va
   sessiyalar ham bor: zaxirani ochiq repozitoriy yoki ommaviy havolaga qo‘ymang.
3. Turso Free hisobida **libSQL bilan mos** bazaga aynan shu to‘liq snapshotni
   import qiling. Rasmiy CLI misoli:

   ```sh
   turso db import /secure/path/idrok-backup.sqlite
   ```

   Importdan keyin baza manzili va shu bazaga cheklangan o‘qish/yozish tokenini
   oling. Tokenni chatga yoki kodga joylamang. Yangi baza yaratish hisoblar va
   parollarni o‘zidan-o‘zi ko‘chirmaydi.
4. Yangi server hali ishga tushirilmasdan `.env` orqali tashqi bazani tekshiring:

   ```sh
   npm run storage -- check
   npm run storage -- verify /secure/path/idrok-backup.sqlite
   ```

   `verify` barcha jadvallardagi qatorlar va SHA-256 yig‘indilarni solishtiradi,
   PDF baytlari va parol xeshlarini ham qamrab oladi. Natija `ok: true` bo‘lsin.
   Tokenlar, parollar va jadval mazmuni terminalga chiqarilmaydi. Bu tekshiruv
   davomida eski saytga yangi ma’lumot kiritilmasligi kerak; aks holda yakuniy
   snapshot/importni qayta olish zarur.
5. `render-free-turso.example.yaml` yangi, alohida bepul xizmat uchun namuna.
   Avval yangi xizmatning `onrender.com` manzili bilan `APP_ORIGIN`ni belgilang.
   Login, ro‘yxatdan o‘tish, student/teacher/admin ruxsatlari, 20 MB fayl,
   PDF, natijalar, test o‘yini va qayta deploydan keyingi saqlanishni sinang.
6. Faqat ma’lumotlar va haqiqiy onlayn sinovlar tasdiqlangach mavjud xizmatni
   yangilang yoki domenni yangi xizmatga ko‘chiring. Yakuniy
   `APP_ORIGIN=https://idrok-math.uz` bo‘lsin. Pochta MX va FTP yozuvlarini
   o‘zgartirish shart emas. Import qilingan yangi bazaga ikkita ishlab turgan
   Idrok serverini bir vaqtda ulash bu versiyada sinovdan o‘tmagan.

Administratorning mavzulari va PDFlaridan olingan mazmun zaxirasi to‘liq
SQLite zaxirasi o‘rnini bosmaydi. Talabaning yopiq ishlari, parol xeshlari va
tiklash ma’lumotlari olinmagan bo‘lsa, “barcha hisoblar saqlandi” deb bo‘lmaydi.

## Render server sozlamalari

| Kalit | Qiymat |
| --- | --- |
| `TURSO_DATABASE_URL` | Turso ko‘rsatgan `libsql://...turso.io` |
| `TURSO_AUTH_TOKEN` | Faqat shu bazaga berilgan server tokeni |
| `IDROK_REQUIRE_REMOTE_DB` | `1` |
| `APP_ORIGIN` | Sinovda yangi xizmat URL’i; yakunda `https://idrok-math.uz` |
| `IDROK_TRUST_PROXY` | `1` |
| `IDROK_MAX_STORAGE_MB` | `2048` |

## Tekshiruvlar

```sh
npm ci --include=dev
npm run build
npm test
```

`storage.test.mjs` WAL snapshotini, PDF va xeshlar saqlanishini, mavjud zaxira
ustiga yozmaslikni, noto‘g‘ri sozlamada lokal bazaga o‘tmaslikni tekshiradi.
`roles36.test.mjs --libsql` haqiqiy native libSQL drayveri bilan mahalliy test:
ro‘yxatdan o‘tish, guruh, o‘qituvchi chegarasi, admin biriktirishi, fayllar va
restartdan keyingi holat. Bu testlar haqiqiy Turso Cloud ulanishi tekshirilganini
anglatmaydi; u hisob va token bilan alohida tekshiriladi.

Manbalar:
- https://github.com/tursodatabase/libsql-js
- https://docs.turso.tech/cloud/limitations
- https://turso.tech/blog/migrating-and-importing-sqlite-to-turso-just-got-easier
- https://render.com/docs/blueprint-spec
