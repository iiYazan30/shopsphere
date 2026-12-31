# تجهيز DBeaver للتسجيل

الشرح للنسخة المجانية (Community) على كمبيوتر المتحدث، بعد ما ينزّل المشروع والداتا حسب [HANDOFF.md](../../HANDOFF.md)، لأن القاعدة شغالة عليه. **ما جرّبنا DBeaver نفسه لسا، فخطوات البرنامج هون مأخوذة من
التوثيق الرسمي وما انجربت.** جمل الـ SQL نفسها انجربت على القاعدة. إذا اسم زر طلع مختلف شوي عندكم، هاد السبب.

## 1. التنزيل

نزّلوه من <https://dbeaver.io/download/> (نسخة Windows installer). أول اتصال بـ MySQL بيطلب ينزّل الـ driver: وافقوا، وبدّه إنترنت مرة وحدة.

## 2. ثلاث اتصالات

لكل اتصال: **Database → New Database Connection → MySQL**. كلمات السر موجودة بملف `.env`. اكتبوها بخانة Password بس، وعلّموا
Save password. **ما بتنكتب كلمة سر بأي ملف ولا بأي استعلام.**

| اسم الاتصال | Host | Port | Database | Username | كلمة السر من `.env` |
|---|---|--:|---|---|---|
| `ShopSphere main (read only)` | 127.0.0.1 | 3307 | shopdb_full | root | `MYSQL_ROOT_PASSWORD` |
| `ShopSphere test` | 127.0.0.1 | 3307 | shopdb_test | app | `APP_DB_PASSWORD` |
| `ShopSphere replica` | 127.0.0.1 | 3308 | shopdb_full | root | `MYSQL_ROOT_PASSWORD` |

- **main** بيستخدم root لأن جدول الاستعلامات البطيئة (`performance_schema`) ما بيقراه أي حساب ثاني عنا. عشان هيك لازم نقفله (الخطوة 3).
- **test** للـ deadlock اليدوي بس. القاعدة `shopdb_test` مش موجودة عادةً: بتنعمل بـ `bash video/dbeaver/oversell-keep.sh`، فقبلها الاتصال بيفشل وهاد طبيعي.
- **replica** بيشتغل بس بعد `bash replication/setup.sh`.
- طلع خطأ `Public Key Retrieval is not allowed`؟ من Driver properties خلّوا `allowPublicKeyRetrieval` = `true`.

## 3. قفل الاتصال الرئيسي: قراءة بس

بإعدادات اتصال **main** بس: **Edit Connection → Initialization → Bootstrap queries → Configure → Add**، واكتبوا:

```sql
SET SESSION TRANSACTION READ ONLY;
```

هيك MySQL نفسه برفض أي تعديل من هالاتصال. وعلّموا كمان **Read-only connection** بقسم Security. إذا هالخيار الثاني منع `EXPLAIN`، شيلوه وخلّوا الأول.
أول جملة بكل ملف بتعمل نفس القفل، يعني حماية ثانية: شغّلوها أول إشي.

**لا تعملوا هالقفل على اتصال replica.** بدنا الخطأ يجي من السيرفر الثاني نفسه، مش من الإعداد.

**فحص القفل:** شغّلوا `UPDATE products SET price = price WHERE id = 1;` على main. لازم يطلع `Cannot execute statement in a READ ONLY transaction`.
الجملة ما بتغيّر إشي حتى لو القفل مش شغال.

## 4. الإعدادات

| شو | وين |
|---|---|
| تشغيل جملة وحدة | المؤشر جوّا الجملة، بعدين **Ctrl+Enter**. لا تستخدموا Alt+X، لأنه بيشغّل الملف كله |
| كل ملف إله جلسة لحاله | **Window → Preferences → Editors → SQL Editor**: Open separate connection for each editor = **Always**. ضروري للـ deadlock |
| وضع الحفظ | خلّوه **Auto** (Auto-commit). وضع Manual بيترك transaction مفتوحة، وهاي بالضبط المشكلة اللي بينبّه عليها Kibana |
| خطة الاستعلام (`EXPLAIN ANALYZE`) | النتيجة خانة وحدة فيها أسطر كثيرة: اكبسوا عليها و**F7** بيفتحها بلوحة على الجنب. وسّعوا اللوحة |
| حجم الخط | **Ctrl +** جوّا المحرر لحد ما تنقرأ من بعيد. خط جدول النتائج من **Preferences → User Interface → Appearance → Colors and Fonts** |

سطر `Limit: 200 row(s)` فوق الخطة بيضيفه DBeaver، لأنه بيجيب أول 200 سطر بس. ما بيأثر على الكلام.

## 5. إخفاء كلمات السر

- اتصلوا بالثلاث اتصالات قبل التسجيل، عشان ما تطلع نافذة كلمة السر.
- لا تفتحوا Edit Connection ولا ملف `.env` والتسجيل شغال.
- سكّروا أي ملفات SQL ثانية ومشاريع ثانية بالبرنامج.

## 6. مين بيفتح شو

| الملف | المتحدث | الاتصال | المشاهد |
|---|:-:|---|---|
| [1-database.sql](1-database.sql) | 1 | main | 1، 6، 7، 8، 9 |
| [2-application.sql](2-application.sql) | 2 | main | 5، 10 |
| [3-operations.sql](3-operations.sql) | 3 | main | 12 |
| [3-replica.sql](3-replica.sql) | 3 | replica | 13 |
| [deadlock-A.sql](deadlock-A.sql) و [deadlock-B.sql](deadlock-B.sql) | 2 | test | للفحص المباشر بس، مش بالفيديو |

افتحوا الملف بـ **File → Open File**، وتأكدوا من اسم الاتصال فوق المحرر قبل أول جملة. ملف الـ replica لحاله، عشان ما تبدّلوا الاتصال وانتو بتسجلوا.
النتيجة المتوقعة ومدة الانتظار مكتوبين جنب كل جملة.

## 7. الـ deadlock اليدوي

1. بـ Git Bash: `bash video/dbeaver/oversell-keep.sh` (حوالي 45 ثانية). بيعمل متجر تجربة وبيتركه.
2. افتحوا `deadlock-A.sql` و`deadlock-B.sql` جنب بعض على اتصال **test**.
3. الخطوة 1 بالملفين لازم تعطي رقمين **مختلفين**. نفس الرقم يعني إعداد الجلسات من الخطوة 4 مش مضبوط.
4. امشوا حسب الأرقام. بين 6 و7 معكم 50 ثانية. واحد منهم بيطلعله الخطأ `Deadlock found`، والثاني بيكمّل.
5. `ROLLBACK` بالاثنين، بعدين بـ Git Bash: `bash db/test-db.sh drop`.

## المصادر

توثيق DBeaver: [تشغيل SQL](https://dbeaver.com/docs/dbeaver/SQL-Execution/)، [جلسة لكل محرر](https://dbeaver.com/docs/dbeaver/Separate-Connections/)،
[جمل بداية الاتصال](https://github.com/dbeaver/dbeaver/wiki/Configure-Connection-Initialization-Settings)،
[قيود الاتصال](https://github.com/dbeaver/dbeaver/wiki/Managing-security-restrictions-for-database-connection)،
[لوحة القيمة F7](https://github.com/dbeaver/dbeaver/wiki/Value-Panel)، [الاختصارات](https://dbeaver.com/docs/dbeaver/Shortcuts/).
مكان خط جدول النتائج من الذاكرة، مش من التوثيق.
