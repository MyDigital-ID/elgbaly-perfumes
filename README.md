# عطور الجبالي (تجزئة)

الرابط: https://mydigital-id.github.io/elgbaly-perfumes/

## الشكل العام
```
index.html · style.css · script.js · loader.js · install.js   الموقع
admin.html · admin.js                                         لوحة التحكم (كلمة سر + Worker)
service-worker.js · manifest.json · sitemap.xml               التطبيق والـ SEO
site-data.json                                                العطور والأسعار والعروض
assets/
  apple-touch-icon.png · share.jpg
  icons/ · video/splash.mp4
  images/            صور العطور 1.jpg … 233.jpg
    ui/              banner.jpg · bg.jpg · splash-poster.jpg
    offers/          o1.jpg … o4.jpg
  uploads/           ما يرفعه صاحب لوحة التحكم
```

## تنبيه عند الرفع
- لا تستبدل `site-data.json` لو عدّلت أي شيء من لوحة التحكم (أسعار، تصنيف، عروض)، لأن الملف ده فيه بياناتك الحالية.
- `service-worker.js`: غيّر رقم الكاش في أول سطر كلما استبدلت صوراً أو الفيديو.

## لوحة التحكم
- `admin.html` تفتح بكلمة السر، والحفظ بيمر عبر Worker على كلاودفلير (التوكن محفوظ هناك).
- الصور الجديدة تتحفظ في `assets/uploads/`.
