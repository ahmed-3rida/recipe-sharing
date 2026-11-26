# شرح المشروع للمناقشة (Recipe Sharing)

## الفكرة العامة
الموقع بيشتغل من سيرفر واحد (Express) على http://localhost:3000. السيرفر بيقدم صفحات الفرونت (express.static) وفي نفس الوقت بيقدم الـAPI. كل صفحة بتجيب بياناتها بـfetch من الـAPI، والـAPI بيقرأ ويكتب في MySQL.

## 1) قاعدة البيانات (database/schema.sql)
- 6 جداول: categories, recipes, ingredients, recipe_ingredients, reviews, messages. كل جدول له primary key.
- العلاقات: التصنيف له وصفات كتير (recipes.category_id). الوصفة والمكونات many-to-many من خلال جدول recipe_ingredients (فيه recipe_id و ingredient_id و amount). الوصفة لها ريفيوهات كتير (reviews.recipe_id).
- ON DELETE CASCADE: لما تمسح وصفة، ريفيوهاتها ومكوناتها بتتمسح لوحدها.
- في بيانات تجريبية: 5 تصنيفات، 10 وصفات، 6 رسايل، 12 ريفيو، وأكتر من 5 صفوف في كل جدول.

## 2) الباك إند (backend/)
- db.js: بيعمل connection pool بـmysql2 (الإعدادات الافتراضية بتاعة XAMPP: root وبدون باسورد).
- index.js:
  - middleware 1: express.json() عشان يقرأ الـbody. middleware 2: logger بيطبع الميثود والـURL لكل request.
  - CRUD كامل للوصفات والريفيوهات والتصنيفات والرسايل. Status codes: 200 و201 (إضافة) و400 (بيانات غلط) و404 (مش موجود).
  - أي route غير معروف بيرجع 404 برسالة "Route not found" (آخر middleware في الملف).
  - GET /recipes بيحسب متوسط التقييم بـSQL (AVG + JOIN + GROUP BY) وبيدعم الفلاتر q و category و max_time و min_rating.
  - GET /recipes/:id/ingredients: المكونات مع الكميات (الـextra endpoint).
  - GET /stats: بيحسب الأرقام بـCOUNT و SUM و AVG.
  - POST /reviews: بيتأكد من الاسم والإيميل والتقييم من 1 لـ5 والتعليق 10 حروف على الأقل، قبل ما يحفظ.
  - POST/PUT /recipes: بيستخدموا transaction عشان الوصفة ومكوناتها يتحفظوا مع بعض أو ماتحفظش خالص.

## 3) صفحات اليوزر (frontend/)
- index.html + home.js: أحدث 3 وصفات (GET /recipes?limit=3) وقسم "how it works".
- recipes.html + recipes.js: كل الوصفات كروت، وفلتر بالتصنيف والوقت والتقييم، وبحث أثناء الكتابة (input event مع تأخير بسيط).
- recipe.html + recipe.js: بيقرأ id من الرابط (URLSearchParams)، وبيحمّل الوصفة والمكونات والريفيوهات. تحكم عدد الأفراد: الكمية الجديدة = الكمية × الأفراد الجدد ÷ الأفراد الأصليين (دالة parseAmount بتفصل الرقم من الوحدة).
- rate.html + rate.js: فورم التقييم بـvalidation (إيميل، تقييم 1-5، تعليق 10 حروف) وبيعرض الأخطاء تحت الحقول مش alert، وبعدها POST /reviews ويظهر رقم الريفيو.
- my-reviews.html + my-reviews.js: بتكتب الإيميل وتشوف ريفيوهاتك (GET /reviews?search=) وزرار Cancel بيعمل PATCH للحالة hidden.
- about.html + about.js: معلومات وفورم تواصل (POST /messages).
- common.js: دوال مشتركة (api للـfetch، showMessage، validation helpers، recipeCard).

## 4) صفحات الأدمن (frontend/admin/)
- النافبار بتاعتها مختلفة ومفيش لينك ليها في نافبار اليوزر. مفيش login (مش مطلوب).
- Dashboard: كروت إحصائيات من /stats وآخر 5 ريفيوهات.
- Manage recipes: جدول، إضافة، تعديل (بيملا الفورم من GET /recipes/:id وبعدها PUT)، مسح بتأكيد. الـextra: قايمة المكونات بـcheckbox وكمية لكل مكون (many-to-many).
- Manage reviews: فلتر بالحالة (visible/hidden)، تغيير الحالة (PATCH) ومسح.
- Manage categories: إضافة وتعديل ومسح (مينفعش تمسح تصنيف فيه وصفات).
- Messages: قراءة، Mark as read (PATCH)، مسح.

## 5) Postman (postman/collection.json)
28 request لكل الـendpoints، وفيها tests بتتأكد من الـstatus code، ومتغيرات بتاخد الـid من الـPOST وتستخدمه في PUT/PATCH/DELETE.

## 6) تعديلات صغيرة ممكن يطلبوها في المناقشة (وفين تتعدل)
- تغيير اللون الأساسي: css/style.css ← المتغير --primary في أول الملف.
- عدد الوصفات في الهوم: home.js ← الرقم في /recipes?limit=3.
- أقل طول للتعليق: validation في rate.js وكمان في POST /reviews في backend/index.js.
- إضافة فلتر جديد: شوف query params في GET /recipes.

## السيناريو (للعرض)
1. الأدمن يضيف وصفة من Manage recipes ← تظهر في صفحة Recipes. 2. اليوزر يفتح التفاصيل ويضغط Rate this recipe، يجرب بيانات غلط ثم صح. 3. الريفيو يظهر في Manage reviews والأرقام في الداشبورد تزيد. 4. الأدمن يخفيه ← اليوزر يشوف الحالة في My reviews. 5. اليوزر يبعت رسالة والأدمن يقرأها ويمسحها. 6. الأدمن يمسح الوصفة ← تختفي من اليوزر.
