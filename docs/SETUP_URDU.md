# نئے پروجیکٹ کے لیے سیٹ اپ چیک لسٹ

## 1. ریپو بنانا
1. صرف پہلی بار: ٹیمپلیٹ ریپو میں **Settings → General** کھولیں اور **Template repository** پر ٹِک لگائیں۔
2. ٹیمپلیٹ ریپو میں **Use this template → Create a new repository** دبائیں اور **Private** چنیں۔

## 2. چابیاں ڈالنا (Settings → Secrets and variables → Actions)
**Secrets میں:**
- `ANTHROPIC_API_KEY`: آپ کی Anthropic API key
- `OPENAI_API_KEY`: آپ کی OpenAI API key (ChatGPT ریویو کے لیے)

**Variables میں:**
- `OPENAI_MODEL`: وہ ماڈل جو آپ کے OpenAI اکاؤنٹ میں چلتا ہو
- `LOOP_ENABLED`: ابھی نہ ڈالیں، مرحلہ 5 میں `true` کریں گے

ہر کام اور ہر ریویو کا خرچ آپ کے اپنے Anthropic اور OpenAI اکاؤنٹ سے کٹے گا۔

## 3. ریپو کی سیٹنگز
1. **Settings → Actions → General → Workflow permissions** میں **Read and write permissions** چنیں اور **Allow GitHub Actions to create and approve pull requests** پر ٹِک لگائیں۔
2. **Settings → Environments** میں `production` نام کا environment بنائیں۔ (مفت پرائیویٹ ریپو میں approval والا آپشن نہیں ہوتا، پھر بھی ڈیپلائے صرف تب ہوگا جب آپ خود چلائیں گی۔)

## 4. پروجیکٹ کی تفصیل
یہ فائلیں بھرنی ہیں، اور یہ کام آپ چیٹ میں مجھ سے بھی کروا سکتی ہیں:
- `loop.config.json`: پروجیکٹ کا نام اور prefix (جیسے `ERP`)
- `docs/PROJECT_OVERVIEW.md`: یوزرز، رولز، ٹیکنالوجی، بزنس رولز
- `CLAUDE.md`: پروجیکٹ کے خاص اصول
- `docs/ROADMAP.md`: مائل اسٹون اور بیچز

## 5. پورے لوپ کا ٹیسٹ
1. Variable `LOOP_ENABLED` کو `true` کریں۔
2. **Actions → loop-test → Run workflow** چلائیں۔
3. `Loop status` والے ایشو پر دیکھیں: پہلے "کام شروع"، پھر "درستی راؤنڈ 1"، پھر "کنیکٹیوٹی ٹیسٹ کامیاب"۔ ٹیسٹ والا PR merge نہیں ہوتا۔

## 6. روڈ میپ منظور کر کے کام شروع
1. چاہیں تو **plan-review** چلائیں، ChatGPT کی تجاویز پڑھ کر روڈ میپ ٹھیک کریں۔
2. **roadmap-sync** کو "dry run" کے ساتھ چلائیں اور لسٹ دیکھیں۔
3. دوبارہ "dry run" ہٹا کر اور "start loop" لگا کر چلائیں۔ یہی آپ کی منظوری ہے۔

اس کے بعد لوپ خود بناتا، ریویو کرتا، درست کرتا اور merge کرتا رہے گا۔ آپ کو صرف تب بلائے گا جب:
- کوئی مائل اسٹون مکمل ہو (اس کے `Play test` ایشو پر `approved` لیبل لگائیں)
- کوئی PR بار بار ناکام ہو یا ریویو نہ چل سکے (`needs-human`)
- پورا روڈ میپ مکمل ہو جائے

## روکنا اور چلانا
- **روکنا:** `LOOP_ENABLED` کو `false` کریں، یا کوئی بھی ایشو `stop` لیبل کے ساتھ کھولیں۔
- **`needs-human` کے بعد:** PR خود ٹھیک یا بند کریں، `needs-human` لیبل ہٹائیں، پھر **pick-next** چلائیں۔
- **ڈیپلائے:** **Actions → deploy** چلائیں اور `DEPLOY` لکھیں۔ یہ لوپ کبھی خود نہیں کرتا۔
