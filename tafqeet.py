def _ar_under_1000(n: int) -> str:
    ones = ["", "واحد", "اثنان", "ثلاثة", "أربعة", "خمسة", "ستة", "سبعة", "ثمانية", "تسعة"]
    teens = ["عشرة", "أحد عشر", "اثنا عشر", "ثلاثة عشر", "أربعة عشر", "خمسة عشر", "ستة عشر", "سبعة عشر", "ثمانية عشر", "تسعة عشر"]
    tens = ["", "", "عشرون", "ثلاثون", "أربعون", "خمسون", "ستون", "سبعون", "ثمانون", "تسعون"]
    hundreds = ["", "مائة", "مائتان", "ثلاثمائة", "أربعمائة", "خمسمائة", "ستمائة", "سبعمائة", "ثمانمائة", "تسعمائة"]

    parts = []
    h, r = divmod(n, 100)
    if h:
        parts.append(hundreds[h])
    if 10 <= r < 20:
        parts.append(teens[r - 10])
    else:
        t, o = divmod(r, 10)
        if o and t:
            parts.append(f"{ones[o]} و{tens[t]}")
        elif o:
            parts.append(ones[o])
        elif t:
            parts.append(tens[t])
    return " و".join(parts)

def amount_to_arabic(amount: float, currency: str = "DZD") -> str:
    curr_map = {
        "DZD": ("دينار جزائري", "سنتيم"),
        "USD": ("دولار أمريكي", "سنت"),
        "EUR": ("يورو", "سنت"),
    }
    main_unit, sub_unit = curr_map.get(currency.upper(), (currency, "جزء"))
    whole = int(amount)
    cents = int(round((amount - whole) * 100))

    if whole == 0:
        words = "صفر"
    else:
        parts = []
        billions, rem = divmod(whole, 1_000_000_000)
        millions, rem = divmod(rem, 1_000_000)
        thousands, rest = divmod(rem, 1_000)
        if billions:
            parts.append("مليار" if billions == 1 else "ملياران" if billions == 2 else f"{_ar_under_1000(billions)} {'مليارات' if billions <= 10 else 'مليار'}")
        if millions:
            parts.append("مليون" if millions == 1 else "مليونان" if millions == 2 else f"{_ar_under_1000(millions)} {'ملايين' if millions <= 10 else 'مليون'}")
        if thousands:
            parts.append("ألف" if thousands == 1 else "ألفان" if thousands == 2 else f"{_ar_under_1000(thousands)} {'آلاف' if thousands <= 10 else 'ألف'}")
        if rest:
            parts.append(_ar_under_1000(rest))
        words = " و".join(parts)

    res = f"{words} {main_unit}"
    if cents > 0:
        res += f" و{_ar_under_1000(cents)} {sub_unit}"
    return res

def _fr_under_100(n: int) -> str:
    units = ["zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf",
             "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize", "dix-sept", "dix-huit", "dix-neuf"]
    tens = ["", "", "vingt", "trente", "quarante", "cinquante", "soixante", "soixante", "quatre-vingt", "quatre-vingt"]
    if n < 20:
        return units[n]
    t, u = divmod(n, 10)
    if t in (7, 9):
        u += 10
        sep = "-et-" if (t == 7 and u == 11) else "-"
        return f"{tens[t]}{sep}{units[u]}"
    if u == 0:
        return "quatre-vingts" if t == 8 else tens[t]
    sep = "-et-" if (u == 1 and t != 8) else "-"
    return f"{tens[t]}{sep}{units[u]}"

def _fr_under_1000(n: int) -> str:
    h, r = divmod(n, 100)
    parts = []
    if h == 1:
        parts.append("cent")
    elif h > 1:
        parts.append(f"{_fr_under_100(h)} cent{'s' if r == 0 else ''}")
    if r > 0:
        parts.append(_fr_under_100(r))
    return " ".join(parts)

def amount_to_french(amount: float, currency: str = "DZD") -> str:
    curr_map = {
        "DZD": ("Dinars Algériens", "Centimes"),
        "USD": ("Dollars Américains", "Cents"),
        "EUR": ("Euros", "Centimes"),
    }
    main_unit, sub_unit = curr_map.get(currency.upper(), (currency, "Centimes"))
    whole = int(amount)
    cents = int(round((amount - whole) * 100))

    if whole == 0:
        words = "zéro"
    else:
        parts = []
        millions, rem = divmod(whole, 1_000_000)
        thousands, rest = divmod(rem, 1_000)
        if millions:
            parts.append("un million" if millions == 1 else f"{_fr_under_1000(millions)} millions")
        if thousands:
            parts.append("mille" if thousands == 1 else f"{_fr_under_1000(thousands)} mille")
        if rest:
            parts.append(_fr_under_1000(rest))
        words = " ".join(parts)

    res = f"{words.capitalize()} {main_unit}"
    if cents > 0:
        res += f" et {_fr_under_100(cents)} {sub_unit}"
    return res
