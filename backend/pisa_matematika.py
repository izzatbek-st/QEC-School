"""PISA uslubidagi tayyor matematika kursi: 10 ta dars, 10 ta test va yakuniy test.

Savollar shu platforma uchun yozilgan, PISA'ning rasmiy savollari emas. Har testda 1 dan 6 gacha
har darajadan bittadan savol bor. Darajalar muallif bahosi, haqiqiy o'quvchilarda hali o'lchanmagan.
"""

import json
import re

TITLE = "PISA matematika"
BLOCK = {
    "title": TITLE,
    "category": "Matematika",
    "desc": "Hayotiy masalalar orqali matematika. Har testda 1 dan 6 gacha PISA darajasidagi savollar bor.",
    "badge": "PISA",
    "badge_class": "bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300",
}
PASSING_SCORE = 30  # testda 5-6-darajali savollar ham bor, shuning uchun chegara past

M, B, S, D = "miqdor", "boglanish", "shakl", "malumot"


def num(level, domain, text, answer, why, tolerance=0):
    return {"type": "numeric", "level": level, "domain": domain, "question": text,
            "correct_answer": answer, "tolerance": tolerance, "explanation": why}


def pick(level, domain, text, options, right, why):
    return {"type": "single_choice", "level": level, "domain": domain, "question": text,
            "options": [{"id": i + 1, "text": o, "isCorrect": i == right} for i, o in enumerate(options)],
            "explanation": why}


def _line(x1, y1, x2, y2, extra="stroke-opacity='.25'"):
    return f"<line x1='{x1}' y1='{y1}' x2='{x2}' y2='{y2}' stroke='currentColor' {extra}/>"


def _text(x, y, value, anchor="middle"):
    return f"<text x='{x}' y='{y}' font-size='12' fill='currentColor' text-anchor='{anchor}'>{value}</text>"


def _svg(body, label):
    return (f"<br><svg viewBox='0 0 360 220' width='360' role='img' aria-label=\"{label}\" "
            f"style='max-width:100%;height:auto'>{body}</svg><br>")


def _walk_graph():
    x, y = (lambda t: 55 + t * 14), (lambda m: 180 - m * 0.125)
    grid = "".join(_line(55, y(m), 335, y(m)) + _text(48, y(m) + 4, m, "end") for m in range(0, 1201, 200))
    grid += "".join(_line(x(t), 30, x(t), 180) + _text(x(t), 196, t) for t in range(0, 21, 5))
    points = " ".join(f"{x(t)},{y(m)}" for t, m in [(0, 0), (10, 600), (15, 600), (20, 1200)])
    path = f"<polyline points='{points}' fill='none' stroke='currentColor' stroke-width='3'/>"
    return _svg(grid + path + _text(195, 214, "Vaqt, daqiqa") + _text(8, 16, "Uydan masofa, metr", "start"),
                "Uydan masofa grafigi: 10-daqiqada 600 metr, 15-daqiqagacha 600 metr, 20-daqiqada 1200 metr")


def _books_chart():
    days, books = ["Du", "Se", "Ch", "Pa", "Ju"], [4, 6, 3, 7, 5]
    grid = "".join(_line(40, 180 - n * 20, 335, 180 - n * 20) + _text(32, 184 - n * 20, n, "end") for n in range(0, 9))
    bars = "".join(
        f"<rect x='{60 + i * 55}' y='{180 - n * 20}' width='32' height='{n * 20}' fill='currentColor' fill-opacity='.65'/>"
        + _text(76 + i * 55, 198, day) for i, (day, n) in enumerate(zip(days, books)))
    return _svg(grid + bars + _text(8, 14, "Olingan kitoblar soni", "start"),
                "Ustunli diagramma: dushanba 4, seshanba 6, chorshanba 3, payshanba 7, juma 5")


WALK = "Grafikda Dilshodning uydan maktabgacha yo'li ko'rsatilgan. U 20-daqiqada maktabga yetgan." + _walk_graph()
BOOKS = "Diagrammada kutubxonadan har kuni nechta kitob olingani ko'rsatilgan." + _books_chart()

LESSONS = [
    ("Foiz va chegirma", """
<p>Do'konda "-20%" yozuvini ko'rdingiz. Bu qancha pul? PISA'da foiz deyarli doim shunday hayotiy vaziyatda keladi.</p>
<h3>Asosiy qoida</h3>
<p>Foiz <strong>nimadan olinayotganini</strong> aniqlang. 300 000 so'mning 20% i: 300 000 × 0,2 = 60 000 so'm.</p>
<ul><li>20% arzonlashsa, narx 0,8 ga ko'paytiriladi</li><li>20% qimmatlashsa, 1,2 ga ko'paytiriladi</li></ul>
<h3>Namuna</h3>
<p>Poyabzal 250 000 so'm, chegirma 30%. Yangi narx: 250 000 × 0,7 = <strong>175 000 so'm</strong>.</p>
<h3>Ko'p uchraydigan xato</h3>
<p>Ketma-ket foizlarni qo'shib yuborish. Narx avval 10% oshib, keyin yana 10% oshsa, jami 20% emas: 1,1 × 1,1 = 1,21, ya'ni 21% oshadi. Ikkinchi foiz yangi narxdan olinadi.</p>
""", [
        num(1, M, "Bitta daftar 4 000 so'm. 3 ta daftar necha so'm?", 12000, "3 × 4 000 = 12 000 so'm."),
        num(2, M, "Kurtka 300 000 so'm edi, 20% chegirma e'lon qilindi. Endi u necha so'm?", 240000,
            "Chegirma: 300 000 × 0,2 = 60 000. Yangi narx: 300 000 − 60 000 = 240 000 so'm."),
        num(3, M, "Bir xil telefon ikki do'konda 2 400 000 so'm turadi. Birinchi do'kon 15% chegirma, ikkinchisi 300 000 so'm chegirma qildi. Arzonroq do'konda necha so'm to'laysiz?", 2040000,
            "15% chegirma: 360 000 so'm, bu 300 000 dan ko'p. 2 400 000 − 360 000 = 2 040 000 so'm."),
        pick(4, M, "Tovar narxi avval 20% ga oshirildi, keyin yangi narx 20% ga tushirildi. Oxirgi narx boshlang'ich narxga nisbatan qanday?",
             ["O'zgarmagan", "4% arzon", "4% qimmat", "2% arzon"], 1, "1,2 × 0,8 = 0,96. Demak, narx 4% arzonlashgan."),
        num(5, M, "Bitta daftar 8 000 so'm. Do'konda ikkita aksiya bor:<br>A: har 3 ta sotib olinganda 4-daftar tekin.<br>B: har bir daftarga 20% chegirma.<br>Aksiyalarni birga ishlatib bo'lmaydi. Aynan 11 ta daftar uchun eng kamida necha so'm to'lanadi?", 70400,
            "A: 11 tadan 2 tasi tekin, 9 × 8 000 = 72 000. B: 11 × 8 000 × 0,8 = 70 400. B arzonroq."),
        num(6, M, "Sotuvchi narxni avval ma'lum foizga oshirdi, keyin yangi narxni xuddi shuncha foizga tushirdi. Natijada narx boshlang'ichidan 9% past bo'ldi. Bu necha foiz edi?", 30,
            "(1 + x)(1 − x) = 0,91, ya'ni 1 − x² = 0,91. x² = 0,09, x = 0,3, demak 30%."),
    ]),
    ("Nisbat va proportsiya", """
<p>Oshni 4 kishiga pishirishni bilasiz, mehmon esa 10 kishi. Masalliqni qanday ko'paytirasiz? Bu proportsiya.</p>
<h3>Asosiy qoida</h3>
<p>Avval <strong>bitta birlikka</strong> to'g'ri keladiganini toping, keyin kerakli songa ko'paytiring.</p>
<h3>Namuna</h3>
<p>5 kg un 40 000 so'm. 8 kg qancha? 1 kg: 40 000 : 5 = 8 000. 8 kg: 8 × 8 000 = <strong>64 000 so'm</strong>.</p>
<h3>Masshtab</h3>
<p>1:100 000 degani xaritadagi 1 sm haqiqatda 100 000 sm, ya'ni 1 km.</p>
<h3>Ko'p uchraydigan xato</h3>
<p>Aralashmada qismni qismga emas, <strong>butunga</strong> nisbatlash kerak. 1 stakan qiyom va 4 stakan suvda qiyom ulushi 1/4 emas, 1/5.</p>
""", [
        num(1, M, "Bitta tort uchun 3 ta tuxum kerak. 4 ta shunday tort uchun nechta tuxum kerak?", 12, "4 × 3 = 12 ta."),
        num(2, M, "4 kishilik oshga 600 gramm guruch ketadi. 10 kishiga necha gramm guruch kerak?", 1500,
            "Bir kishiga 600 : 4 = 150 g. 10 kishiga 1 500 g."),
        num(3, M, "Xarita masshtabi 1:200 000. Ikki shahar orasi xaritada 7 sm. Haqiqiy masofa necha kilometr?", 14,
            "1 sm = 200 000 sm = 2 km. 7 × 2 = 14 km."),
        pick(4, M, "Sharbat ikki xil tayyorlandi.<br>A: 2 stakan qiyom va 5 stakan suv.<br>B: 3 stakan qiyom va 7 stakan suv.<br>Qaysi biri shirinroq?",
             ["A", "Ikkalasi bir xil", "B", "Aniqlab bo'lmaydi"], 2, "A: 2/7 ≈ 0,286. B: 3/10 = 0,3. B da qiyom ulushi katta."),
        num(5, M, "200 gramm 10% li tuzli eritma bor. Unga necha gramm suv qo'shilsa, eritma 4% li bo'ladi?", 300,
            "Tuz: 20 g. 20 g butunning 4% i bo'lsa, butun 500 g. 500 − 200 = 300 g suv."),
        num(6, M, "Birinchi quvur hovuzni 6 soatda, ikkinchisi 4 soatda to'ldiradi. Ikkalasi 1 soat birga ishladi, keyin birinchisi yopildi. Hovuz to'lishi uchun ikkinchi quvur yana necha daqiqa ishlaydi?", 140,
            "1 soatda 1/6 + 1/4 = 5/12 to'ladi, 7/12 qoladi. 7/12 : 1/4 = 7/3 soat = 140 daqiqa."),
    ]),
    ("Tezlik, vaqt va birliklar", """
<p>Yo'lga qachon chiqish kerak? Buning uchun tezlik, vaqt va masofani bog'lay olish kifoya.</p>
<h3>Asosiy qoida</h3>
<p>Masofa = tezlik × vaqt. Hisoblashdan oldin <strong>birliklarni bir xil qiling</strong>: soatni soatga, metrni metrga.</p>
<ul><li>40 daqiqa = 40/60 soat = 2/3 soat</li><li>km/soat dan m/s ga o'tish uchun 3,6 ga bo'linadi: 36 km/soat = 10 m/s</li></ul>
<h3>Namuna</h3>
<p>Avtobus 50 km/soat tezlikda 30 daqiqa yurdi: 50 × 0,5 = <strong>25 km</strong>.</p>
<h3>Ko'p uchraydigan xato</h3>
<p>O'rtacha tezlikni ikki tezlikning o'rtachasi deb olish. To'g'risi: butun masofa bo'lingan butun vaqtga.</p>
""", [
        num(1, M, "Film 1 soat 30 daqiqa davom etdi. Bu necha daqiqa?", 90, "60 + 30 = 90 daqiqa."),
        num(2, B, "Avtobus bir xil tezlikda 3 soatda 180 km yurdi. Uning tezligi soatiga necha kilometr?", 60, "180 : 3 = 60 km/soat."),
        num(3, B, "Velosipedchi soatiga 15 km tezlikda yuradi. U 40 daqiqada necha kilometr yuradi?", 10, "40 daqiqa = 2/3 soat. 15 × 2/3 = 10 km."),
        num(4, B, "Mashina soatiga 90 km tezlikda ketyapti. Haydovchi xavfni ko'rib, tormozni 1,2 soniyadan keyin bosdi. Shu vaqt ichida mashina necha metr yurdi?", 30,
            "90 km/soat = 25 m/s. 25 × 1,2 = 30 metr."),
        num(5, B, "Haydovchi shaharga soatiga 60 km, xuddi shu yo'ldan qaytishda soatiga 40 km tezlikda yurdi. Butun yo'ldagi o'rtacha tezligi soatiga necha kilometr?", 48,
            "Yo'l 120 km bo'lsin: borish 2 soat, qaytish 3 soat. 240 : 5 = 48 km/soat. 50 emas, chunki sekin yurilgan vaqt ko'proq."),
        num(6, B, "Uzunligi 200 metr va 300 metr bo'lgan ikki poyezd qarama-qarshi kelyapti. Tezliklari soatiga 54 km va 36 km. Old qismlari uchrashgandan keyin necha soniyada bir-biridan butunlay o'tib ketadi?", 20,
            "54 km/soat = 15 m/s, 36 km/soat = 10 m/s, birga 25 m/s. Jami 500 metr: 500 : 25 = 20 soniya."),
    ]),
    ("Grafiklarni o'qish", """
<p>Grafik butun bir voqeani bitta chiziqda aytib beradi. Uni o'qishni bilsangiz, uzun matn kerak emas.</p>
<h3>Asosiy qoida</h3>
<p>Avval <strong>o'qlarni o'qing</strong>: pastda nima, chapda nima, birligi qanday. Keyin chiziqqa qarang.</p>
<ul><li>Chiziq tik ko'tarilsa, o'zgarish tez</li><li>Yotiq bo'lsa, o'zgarish yo'q</li><li>Pastga tushsa, qiymat kamayyapti</li></ul>
<h3>Namuna</h3>
<p>Masofa grafigida chiziq 5 daqiqada 0 dan 400 metrga chiqsa, tezlik 400 : 5 = <strong>80 metr/daqiqa</strong>.</p>
<h3>Ko'p uchraydigan xato</h3>
<p>Masofa grafigini tepalikning rasmi deb o'ylash. Yotiq chiziq "tekis yo'l" emas, "odam to'xtab turibdi" degani.</p>
""", [
        num(1, B, WALK + "Maktab uydan necha metr uzoqda?", 1200, "20-daqiqada masofa 1 200 metr."),
        num(2, B, WALK + "Dilshod yo'lda necha daqiqa to'xtab turgan?", 5, "10 dan 15-daqiqagacha chiziq yotiq: 5 daqiqa."),
        pick(3, B, WALK + "U qaysi oraliqda eng tez yurgan?",
             ["0-10-daqiqa", "10-15-daqiqa", "Hamma joyda bir xil", "15-20-daqiqa"], 3, "Oxirida 5 daqiqada 600 metr (120 m/daq), boshida 10 daqiqada 600 metr (60 m/daq)."),
        num(4, B, WALK + "To'xtashni ham hisobga olganda, uning butun yo'ldagi o'rtacha tezligi daqiqasiga necha metr?", 60, "1 200 : 20 = 60 metr/daqiqa."),
        num(5, B, WALK + "Ukasi 10-daqiqada uydan velosipedda chiqib, uning orqasidan daqiqasiga 200 metr tezlikda yurdi. Ukasi Dilshodga nechanchi daqiqada yetib oladi?", 13,
            "Dilshod 10-15-daqiqalarda 600 metrda turibdi. Ukasi 600 metrni 3 daqiqada bosadi: 10 + 3 = 13-daqiqa."),
        num(6, B, WALK + "Dilshod uydan chiqqan paytda opasi maktabdan uyga qarab daqiqasiga 50 metr tezlikda yo'lga chiqdi. Ular nechanchi daqiqada uchrashadi?", 12,
            "10-daqiqada Dilshod 600 metrda, opasi 1 200 − 500 = 700 metrda. Dilshod to'xtab turadi, opasi unga 600 : 50 = 12-daqiqada yetadi."),
    ]),
    ("Formulalar va tariflar", """
<p>Taksi, internet, svet: hammasida bir xil g'oya bor. Bir qismi doimiy, bir qismi ishlatganingizga qarab o'zgaradi.</p>
<h3>Asosiy qoida</h3>
<p>To'lov = doimiy qism + birlik narxi × miqdor.</p>
<h3>Namuna</h3>
<p>Ijara: 20 000 so'm va har soatiga 15 000 so'm. 4 soat uchun: 20 000 + 4 × 15 000 = <strong>80 000 so'm</strong>.</p>
<h3>Ikki tarifni solishtirish</h3>
<p>Tenglashadigan nuqtani toping. Undan oldin biri, undan keyin ikkinchisi foydali bo'ladi.</p>
<h3>Ko'p uchraydigan xato</h3>
<p>Doimiy qismni ham miqdorga ko'paytirib yuborish.</p>
""", [
        num(1, B, "Madina har oy 50 000 so'm yig'adi. 4 oyda necha so'm yig'adi?", 200000, "4 × 50 000 = 200 000 so'm."),
        num(2, B, "Taksiga o'tirish 5 000 so'm, har kilometri 2 000 so'm. 3 km uchun necha so'm to'lanadi?", 11000, "5 000 + 3 × 2 000 = 11 000 so'm."),
        num(3, B, "Taksiga o'tirish 5 000 so'm, har kilometri 2 000 so'm. Yo'lovchi 25 000 so'm to'ladi. U necha kilometr yurgan?", 10, "25 000 − 5 000 = 20 000. 20 000 : 2 000 = 10 km."),
        num(4, B, "Internet tariflari:<br>A: oyiga 40 000 so'm va har GB uchun 2 000 so'm.<br>B: oyiga 20 000 so'm va har GB uchun 4 000 so'm.<br>Necha GB ishlatilganda ikkala tarif bir xil turadi?", 10,
            "40 000 + 2 000x = 20 000 + 4 000x. 20 000 = 2 000x, x = 10 GB."),
        num(5, B, "Mashinaning to'xtash masofasi (metrda) taxminan d = 0,2v + 0,005v² formula bilan topiladi, v soatiga kilometrda. Tezlik 60 dan 120 ga oshsa, to'xtash masofasi necha marta uzayadi?", 3.2,
            "v = 60: 12 + 18 = 30 metr. v = 120: 24 + 72 = 96 metr. 96 : 30 = 3,2 marta.", 0.01),
        num(6, B, "Konsertga chipta 10 000 so'm bo'lsa, 200 ta sotiladi. Narx har 1 000 so'mga oshirilganda 10 ta kam sotiladi. Eng ko'p tushum uchun chipta necha so'm bo'lishi kerak?", 15000,
            "Narx x ming so'mga oshsa, tushum (10 + x)(200 − 10x) ming so'm. U x = 5 da eng katta: 15 000 so'mdan 150 ta chipta."),
    ]),
    ("Yuza va perimetr", """
<p>Polga plitka kerakmi yoki devor bo'ylab plintus? Birinchisi yuza, ikkinchisi perimetr.</p>
<h3>Asosiy qoida</h3>
<ul><li>Perimetr: shakl atrofining uzunligi (metr)</li><li>Yuza: shakl ichini qoplash uchun joy (kvadrat metr)</li><li>Doira yuzasi: π × r², ya'ni radiusning kvadratiga bog'liq</li></ul>
<h3>Namuna</h3>
<p>Xona 5 m ga 3 m. Plintus: 2 × (5 + 3) = <strong>16 m</strong>. Gilam: 5 × 3 = <strong>15 m²</strong>.</p>
<h3>Ko'p uchraydigan xato</h3>
<p>1 m² ni 100 sm² deb olish. Aslida 1 m² = 100 × 100 = 10 000 sm².</p>
""", [
        num(1, S, "Xona to'g'ri to'rtburchak shaklida: uzunligi 5 m, eni 4 m. Yuzasi necha kvadrat metr?", 20, "5 × 4 = 20 m²."),
        num(2, S, "Uzunligi 12 m, eni 8 m bo'lgan bog' atrofiga panjara o'rnatiladi. Necha metr panjara kerak?", 40, "2 × (12 + 8) = 40 metr."),
        num(3, S, "Pol 6 m ga 4 m. Uni 50 sm ga 50 sm plitkalar bilan qoplash uchun nechta plitka kerak?", 96, "Pol 24 m², bitta plitka 0,25 m². 24 : 0,25 = 96 ta."),
        num(4, S, "Hovli 20 m ga 15 m. Uning ichida to'rt tomoni bo'ylab eni 2 m yo'lak qilindi, o'rtasiga gazon ekildi. Gazon yuzasi necha kvadrat metr?", 176,
            "Har tomondan 2 metrdan ketadi: (20 − 4) × (15 − 4) = 16 × 11 = 176 m²."),
        pick(5, S, "Bir xil qalinlikdagi pitsalar: diametri 30 sm lisi 60 000 so'm, 40 sm lisi 90 000 so'm. Qaysi birida bir so'mga ko'proq pitsa tushadi?",
             ["40 sm li", "30 sm li", "Bir xil", "Aniqlab bo'lmaydi"], 0,
             "Yuzalar nisbati 15² : 20² = 225 : 400, ya'ni kattasi 1,78 marta katta, narxi esa 1,5 marta qimmat."),
        num(6, S, "Uy devoriga taqab to'g'ri to'rtburchak shaklidagi maydon o'raladi, devor tomoniga panjara kerak emas. 40 metr panjara bilan eng ko'pi necha kvadrat metr joy o'rash mumkin?", 200,
            "Eni x bo'lsa, uzunligi 40 − 2x. Yuza x(40 − 2x), x = 10 da eng katta: 10 × 20 = 200 m²."),
    ]),
    ("Hajm va fazoviy tasavvur", """
<p>Akvariumga necha litr suv ketadi? Buning uchun shaklni uch o'lchamda ko'ra bilish kerak.</p>
<h3>Asosiy qoida</h3>
<p>Qutining hajmi = uzunlik × en × balandlik. 1 litr = 1 000 sm³.</p>
<h3>Namuna</h3>
<p>Quti 20 × 10 × 15 sm: 3 000 sm³ = <strong>3 litr</strong>.</p>
<h3>Foydali usul</h3>
<p>Murakkab shaklni ko'z oldingizga keltirolmasangiz, chizing yoki qog'ozga yoyib ko'ring.</p>
<h3>Ko'p uchraydigan xato</h3>
<p>Tomonlar 2 marta kattalashsa, hajm ham 2 marta oshadi deb o'ylash. Aslida 2 × 2 × 2 = 8 marta oshadi.</p>
""", [
        num(1, S, "Kubning nechta yog'i bor?", 6, "Tepa, past va 4 ta yon tomon: 6 ta."),
        num(2, S, "Qutining o'lchamlari 5 sm, 4 sm va 3 sm. Hajmi necha kub santimetr?", 60, "5 × 4 × 3 = 60 sm³."),
        num(3, S, "Akvariumning ichki o'lchamlari: uzunligi 50 sm, eni 30 sm, balandligi 40 sm. To'la bo'lsa, unga necha litr suv sig'adi?", 60, "50 × 30 × 40 = 60 000 sm³ = 60 litr."),
        num(4, S, "Tubi 50 sm ga 30 sm bo'lgan akvariumda suv 25 sm balandlikda turibdi. Tosh butunlay cho'ktirilganda suv 27 sm ga ko'tarildi. Tosh hajmi necha kub santimetr?", 3000,
            "Suv 2 sm ko'tarildi: 50 × 30 × 2 = 3 000 sm³."),
        num(5, S, "27 ta kichik kubdan 3 × 3 × 3 katta kub yasaldi va tashqarisi bo'yaldi. Nechta kichik kubning aynan 2 ta yog'i bo'yalgan?", 12,
            "Bular qirralarning o'rtasidagi kublar. Kubda 12 ta qirra bor, har birida bittadan: 12 ta."),
        num(6, S, "Yopiq qutining o'lchamlari 4 dm, 2 dm va 1 dm. Chumoli bir uchidan qarama-qarshi, eng uzoq uchigacha faqat quti sirti bo'ylab yuradi. Eng qisqa yo'l necha dm?", 5,
            "Ikki yoqni yoyib, bitta to'rtburchak qilamiz. Eng qisqasi (2 + 1) ga 4 dm: √(3² + 4²) = 5 dm."),
    ]),
    ("Jadval, diagramma va o'rtacha", """
<p>Yangilik va reklamada raqamlar ko'p. Ularni to'g'ri o'qigan odamni aldash qiyin.</p>
<h3>Asosiy tushunchalar</h3>
<ul><li>O'rtacha: hamma qiymatlar yig'indisi bo'lingan ularning soniga</li><li>Mediana: tartiblangan qatorning o'rtasidagi qiymat</li><li>Moda: eng ko'p uchragan qiymat</li></ul>
<h3>Namuna</h3>
<p>3, 4, 4, 9: o'rtacha 20 : 4 = <strong>5</strong>, moda <strong>4</strong>.</p>
<h3>Ko'p uchraydigan xato</h3>
<p>Diagrammada o'q 0 dan boshlanganini tekshirmaslik. O'q 90 dan boshlansa, kichkina farq juda katta ko'rinadi.</p>
""", [
        num(1, D, BOOKS + "Payshanba kuni nechta kitob olingan?", 7, "Payshanba ustuni 7 gacha chiqqan."),
        num(2, D, BOOKS + "Besh kunda jami nechta kitob olingan?", 25, "4 + 6 + 3 + 7 + 5 = 25 ta."),
        num(3, D, BOOKS + "Bir kunda o'rtacha nechta kitob olingan?", 5, "25 : 5 = 5 ta."),
        num(4, D, BOOKS + "Shanba kuni nechta kitob olinsa, olti kunlik o'rtacha 6 ta bo'ladi?", 11, "6 × 6 = 36 ta kerak. 36 − 25 = 11 ta."),
        pick(5, D, "Reklamadagi diagrammada vertikal o'q 0 dan emas, 95 dan boshlangan. Sotuv o'tgan yili 96 ta, bu yil 98 ta. Diagrammada bu yilgi ustun 3 marta baland ko'rinadi. Sotuv aslida necha foizga oshgan?",
             ["200%", "300%", "Taxminan 2%", "3%"], 2, "98 − 96 = 2 ta. 2 : 96 ≈ 0,021, ya'ni taxminan 2%."),
        num(6, D, "Beshta natural sonning o'rtachasi 6, medianasi 7, yagona modasi 8. Eng kichik son ko'pi bilan nechaga teng bo'lishi mumkin?", 3,
            "Yig'indi 30. Mediana 7, 8 esa kamida ikki marta: a, b, 7, 8, 8. a + b = 7. Moda faqat 8 bo'lishi uchun a va b har xil: 3 va 4."),
    ]),
    ("Ehtimollik", """
<p>"Yomg'ir ehtimoli 70%" degani nima? Ehtimollik aniq javob emas, imkoniyatni o'lchash usuli.</p>
<h3>Asosiy qoida</h3>
<p>Ehtimollik = kerakli natijalar soni : barcha teng imkoniyatli natijalar soni.</p>
<h3>Namuna</h3>
<p>Kubik tashlanganda juft son tushishi: 2, 4, 6 kerakli, jami 6 ta natija. 3 : 6 = <strong>50%</strong>.</p>
<h3>Ko'p uchraydigan xato</h3>
<p>Tanga 5 marta gerb tushdi, endi raqam tushishi kerak deb o'ylash. Tanga o'tmishni eslamaydi, har safar 50%.</p>
""", [
        pick(1, D, "Qopda 1 ta qizil va 9 ta ko'k shar bor. Qaramasdan bittasi olindi. Qaysi rang chiqishi ehtimoli kattaroq?",
             ["Qizil", "Ko'k", "Ikkalasi teng", "Aniqlab bo'lmaydi"], 1, "Ko'k sharlar ko'proq: 10 tadan 9 ta."),
        num(2, D, "Qopda 3 ta qizil, 5 ta ko'k va 2 ta yashil shar bor. Ko'k shar chiqish ehtimoli necha foiz?", 50, "Jami 10 ta, ko'k 5 ta: 5 : 10 = 50%."),
        num(3, D, "Oddiy tanga ketma-ket 3 marta gerb tomoni bilan tushdi. To'rtinchi safar ham gerb tushish ehtimoli necha foiz?", 50, "Oldingi natijalar ta'sir qilmaydi: 50%."),
        pick(4, D, "Ikkita oddiy kubik tashlandi. Ochkolar yig'indisi 7 bo'lish ehtimoli qancha?",
             ["1/12", "1/7", "1/36", "1/6"], 3, "Jami 36 ta natija. 7 chiqadiganlari: 1+6, 2+5, 3+4, 4+3, 5+2, 6+1, jami 6 ta. 6/36 = 1/6."),
        num(5, D, "1 000 kishidan 10 nafari kasal. Test kasallarning 90% ini topadi, lekin sog'lomlarning ham 10% ida xato \"kasal\" deb chiqadi. Test jami nechta odamda \"kasal\" deb chiqadi?", 108,
            "Kasallardan 9 ta, sog'lom 990 kishidan 99 ta. Jami 108 ta."),
        pick(6, D, "1 000 kishidan 10 nafari kasal. Test kasallarning 90% ini topadi, lekin sog'lomlarning ham 10% ida xato \"kasal\" deb chiqadi. Bir odamning testi \"kasal\" chiqdi. U haqiqatan kasal bo'lish ehtimoli qancha?",
             ["Taxminan 90%", "Taxminan 50%", "Taxminan 8%", "Taxminan 1%"], 2, "\"Kasal\" chiqqan 108 kishidan faqat 9 tasi kasal: 9 : 108 ≈ 8%."),
    ]),
    ("Murakkab masalalar", """
<p>PISA'ning qiyin savollarida qaysi formula kerakligi aytilmaydi. Uni o'zingiz topasiz.</p>
<h3>To'rt qadam</h3>
<ol><li><strong>Tushunish:</strong> nima berilgan, nima so'ralgan?</li><li><strong>Soddalashtirish:</strong> ortiqcha ma'lumotni olib tashlang, chizma yoki jadval qiling</li><li><strong>Yechish</strong></li><li><strong>Tekshirish:</strong> javob hayotda mantiqan to'g'rimi?</li></ol>
<h3>Namuna</h3>
<p>50 bolani 12 o'rinli mashinalarda olib borish kerak. 50 : 12 ≈ 4,2. Hayotda 4,2 ta mashina bo'lmaydi, demak <strong>5 ta</strong> kerak.</p>
<h3>Ko'p uchraydigan xato</h3>
<p>Hisobni to'g'ri qilib, savolga javob bermaslik. Oxirida savolni yana bir marta o'qing.</p>
""", [
        num(1, M, "Sardorda 100 000 so'm bor edi, 65 000 so'mini sarfladi. Necha so'm qoldi?", 35000, "100 000 − 65 000 = 35 000 so'm."),
        num(2, M, "26 o'quvchini ekskursiyaga olib borish kerak. Bitta mikroavtobusga 8 o'quvchi sig'adi. Kamida nechta mikroavtobus kerak?", 4, "26 : 8 = 3,25. 3 tasi yetmaydi, demak 4 ta."),
        num(3, M, "Pechga bir vaqtda 2 ta tort sig'adi, har safar 45 daqiqa pishadi. 7 ta tortni pishirishga kamida necha daqiqa ketadi?", 180, "7 ta tort uchun 4 marta pishirish kerak: 4 × 45 = 180 daqiqa."),
        num(4, B, "A printer 900 000 so'm, bir varaq chop etish 100 so'm. B printer 1 500 000 so'm, bir varaq 40 so'm. Necha varaqdan keyin umumiy xarajat tenglashadi?", 10000,
            "Narx farqi 600 000, har varaqda 60 so'm tejaladi: 600 000 : 60 = 10 000 varaq."),
        num(5, S, "Konsert maydoni 50 m ga 40 m, uning 10% ini sahna egallagan. Qolgan joyda har kvadrat metrda o'rtacha 4 kishi turibdi. Tomoshabinlar taxminan necha kishi?", 7200,
            "Maydon 2 000 m², sahnasiz 1 800 m². 1 800 × 4 = 7 200 kishi."),
        num(6, B, "Ko'ldagi suv o'ti har kuni ikki baravar ko'payadi. Bitta o'simlikdan boshlansa, ko'l 30 kunda to'liq qoplanadi. 4 ta o'simlikdan boshlansa, necha kunda qoplanadi?", 28,
            "Bitta o'simlik 2 kunda 4 taga yetadi. 4 tadan boshlash 2 kun oldinda bo'lish demak: 30 − 2 = 28 kun."),
    ]),
]

FINAL = [
    pick(1, M, "Dars soat 14:50 da boshlanib, 45 daqiqa davom etadi. U qachon tugaydi?", ["15:25", "15:45", "15:35", "15:95"], 2, "14:50 + 10 daqiqa = 15:00, yana 35 daqiqa: 15:35."),
    num(1, D, "Harorat: dushanba 12°, seshanba 15°, chorshanba 9°, payshanba 11°. Eng sovuq kuni necha daraja bo'lgan?", 9, "Eng kichik qiymat chorshanbada: 9°."),
    num(2, S, "Kvadrat shaklidagi gulzorning perimetri 36 metr. Bir tomoni necha metr?", 9, "36 : 4 = 9 metr."),
    num(2, B, "Printer bir daqiqada 12 varaq chiqaradi. 5 daqiqada necha varaq chiqaradi?", 60, "5 × 12 = 60 varaq."),
    num(3, M, "Bir dollar 12 500 so'm. Bank almashtirilayotgan summadan 2% komissiya oladi. 500 000 so'mga necha dollar olasiz?", 39.2,
        "Komissiya 10 000 so'm, 490 000 so'm qoladi. 490 000 : 12 500 = 39,2 dollar.", 0.01),
    num(3, D, "Aziza to'rtta testdan 4, 5, 3 va 5 baho oldi. Beshinchi testdan necha olsa, o'rtachasi 4,4 bo'ladi?", 5, "5 × 4,4 = 22. 22 − 17 = 5."),
    num(4, S, "Uzunligi 13 metr narvon devorga suyab qo'yilgan. Uning pasti devordan 5 metr uzoqda. Narvon devorning necha metr balandligiga yetadi?", 12, "√(13² − 5²) = √144 = 12 metr."),
    num(4, B, "Bakda 240 litr suv bor. Daqiqasiga 8 litr oqib chiqadi, bir vaqtda 3 litr quyiladi. Bak necha daqiqada bo'shaydi?", 48, "Har daqiqa 5 litr kamayadi: 240 : 5 = 48 daqiqa."),
    num(5, S, "Radiusi 5 sm bo'lgan yaxlit metall shar 3 kg. Xuddi shu metalldan radiusi 10 sm shar quyilsa, u necha kg bo'ladi?", 24, "Radius 2 marta oshsa, hajm 2³ = 8 marta oshadi: 3 × 8 = 24 kg."),
    num(5, B, "Telefon zaryadi 4 soatda 100% dan 60% ga bir tekis tushdi. Keyin o'yin ochildi va zaryad 2 marta tezroq kamaya boshladi. Telefon 100% dan boshlab jami necha soat ishlaydi?", 7,
        "Avval soatiga 10%, keyin 20%. Qolgan 60% ga 3 soat ketadi: 4 + 3 = 7 soat."),
    num(6, M, "Tovar sotuvchiga 80 000 so'mga tushgan. U yorliqdagi narxdan 25% chegirma qilgandan keyin ham 20% foyda ko'rmoqchi. Yorliqqa necha so'm yozishi kerak?", 128000,
        "Sotuv narxi 80 000 × 1,2 = 96 000. Bu yorliqdagi narxning 75% i: 96 000 : 0,75 = 128 000 so'm."),
    pick(6, D, "Qopda 4 ta qizil va 6 ta ko'k shar bor. Ketma-ket 2 ta shar olindi, birinchisi qaytarib qo'yilmadi. Ikkalasi bir xil rangda bo'lish ehtimoli qancha?",
         ["7/15", "13/25", "1/2", "8/15"], 0, "(4 × 3 + 6 × 5) : (10 × 9) = 42/90 = 7/15."),
]


def build_topics() -> list[dict]:
    """Topic yozuvlari uchun tayyor lug'atlar, tartib bilan."""
    topics = []

    def add_quiz(title, prefix, questions):
        data = [{"id": f"{prefix}-{i}", "points": 1, **question} for i, question in enumerate(questions, start=1)]
        for question in data:  # rasm alohida maydonda: o'qituvchi savolni tahrirlaganda kod ko'rinmaydi
            figure = re.search(r"<br>(<svg.*</svg>)<br>", question["question"])
            if figure:
                question["figure"] = figure.group(1)
                question["question"] = question["question"].replace(figure.group(0), " ")
        topics.append({"title": title, "item_type": "quiz", "content": "", "passing_score": PASSING_SCORE,
                       "quiz_data": json.dumps(data, ensure_ascii=False)})

    for number, (title, content, questions) in enumerate(LESSONS, start=1):
        topics.append({"title": title, "item_type": "lesson", "content": content.strip()})
        add_quiz(f"{title}: test", f"pm{number}", questions)
    add_quiz("Yakuniy test", "pmy", FINAL)
    for index, topic in enumerate(topics):
        topic["order_index"] = index
    return topics
