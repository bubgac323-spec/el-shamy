# الشامي — منصة تعليمية لطلاب الثانوية العامة

منصة ويب متكاملة (React + Firebase) لبيع الكورسات المسجّلة: محاضرات فيديو محمية، امتحانات إلكترونية بتصحيح فوري، لوحة شرف، مجموعات سنتر وحضور بالكود، طلبات اشتراك بإيصالات تحويل، ولوحة تحكم كاملة للمستر.

> **يعمل فوراً بدون أي إعداد:** عند تشغيل المشروع بدون مفاتيح Firebase تدخل المنصة في **وضع المعاينة** ببيانات تجريبية كاملة الوظائف محفوظة في المتصفح.

---

## المميزات

### للطالب
- **الكورسات:** تصفية حسب الصف، صفحة تفاصيل للكورس، معاينة مجانية لأول محاضرة، اشتراك شهري أو ترم.
- **مشغّل المحاضرات:** فيديو يوتيوب مدمج (نطاق `youtube-nocookie`)، علامة مائية باسم الطالب تتحرك داخل الفيديو، حفظ موضع المشاهدة تلقائياً والعودة إليه، مرفقات PDF وصور.
- **الامتحانات:** مؤقت، خريطة أسئلة، حفظ محلي للإجابات، تسليم تلقائي عند انتهاء الوقت، تصحيح فوري مع مراجعة الإجابات والشرح، نقاط تُضاف إلى لوحة الشرف.
- **لوحة الطالب:** الكورسات، نسبة الإنجاز، الإشعارات، طلبات الدفع، الحضور، الملف الشخصي.
- **الحضور:** تسجيل الحضور بكود الحصة الذي يعلنه المستر.
- **PWA:** يمكن تثبيت المنصة على الموبايل، وتعمل الصفحات التي زارها الطالب بدون إنترنت.

### للمستر (لوحة التحكم)
- **الكورسات:** إضافة وتعديل وحذف الكورسات والأقسام والمحاضرات، رفع صورة الغلاف والمرفقات، ترتيب بالسحب بالأزرار.
- **الامتحانات:** إنشاء امتحان لكل محاضرة، محرر أسئلة (اختيار من متعدد / صح وخطأ) مع تحديد الإجابة الصحيحة والشرح، نتائج الطلاب.
- **طلبات الدفع:** مراجعة الإيصال، قبول وتفعيل الاشتراك فوراً، أو رفض مع ذكر السبب.
- **الطلاب:** بحث بالاسم أو رقم الموبايل، حظر، إعادة تعيين الجهاز، تفعيل اشتراك يدوي.
- **المجموعات والحضور:** إنشاء المجموعات وإضافة الطلاب، فتح حصة وتوليد كود حضور، سجل الحضور.
- **الإعدادات:** هوية المنصة، صفحة الهبوط، أرقام الدفع، التواصل، الأسئلة الشائعة.

### الحماية
- **جهاز واحد لكل حساب:** أي تسجيل دخول من جهاز جديد يُخرج الجهاز القديم تلقائياً.
- **مفاتيح الإجابات** محفوظة في مجموعة لا يقرأها إلا الأدمن، والتصحيح يتم على الخادم (Cloud Functions).
- **قواعد Firestore و Storage** تمنع الوصول إلى محتوى الكورسات لغير المشتركين، وتمنع تعديل الدرجات والنقاط من المتصفح.

---

## التشغيل محلياً

```bash
npm install
npm run dev        # http://localhost:5173
```

### حسابات المعاينة
| الدور | البريد | كلمة المرور |
|---|---|---|
| أدمن | `admin@el-shamy.demo` | `Admin@123` |
| طالب | `ahmed@student.demo` | `Student@123` |

توجد 14 طالبة وطالباً آخر في البيانات التجريبية، كلمة المرور الموحدة: `Student@123`.

> بيانات المعاينة تُحفظ في `localStorage`، ويمكن إعادة ضبطها من شريط «وضع المعاينة» أسفل يسار الصفحة (زر إعادة ضبط البيانات) أو بمسح بيانات الموقع. يتيح الشريط أيضاً الدخول السريع بحساب طالب أو أدمن، ومحاكاة تسجيل الدخول من جهاز آخر.

---

## ربط Firebase (الإنتاج)

### 1) أنشئ المشروع
من [Firebase Console](https://console.firebase.google.com/):
1. أنشئ مشروعاً جديداً.
2. **Authentication** ← فعّل مزوّد **البريد الإلكتروني وكلمة المرور**.
3. **Firestore Database** ← أنشئ قاعدة البيانات.
4. **Storage** ← فعّل التخزين.
5. **Project settings ← Your apps ← Web** ← سجّل تطبيق ويب وانسخ المفاتيح.

### 2) أضف المفاتيح
انسخ `.env.example` إلى `.env` واملأ القيم:

```bash
cp .env.example .env
```

```env
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your-project
VITE_FIREBASE_STORAGE_BUCKET=your-project.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=...
VITE_FIREBASE_APP_ID=...
```

> عند النشر على **Firebase Hosting** لا تحتاج هذه المفاتيح: المنصة تقرأ إعدادات المشروع تلقائياً من `/__/firebase/init.json`.

### 3) ثبّت أدوات Firebase وسجّل الدخول
```bash
npm install -g firebase-tools
firebase login
```

عدّل `.firebaserc` وضع معرّف مشروعك مكان `your-firebase-project-id`.

### 4) انشر القواعد والفهارس
```bash
firebase deploy --only firestore:rules,firestore:indexes,storage
```

### 5) انشر Cloud Functions (التصحيح التلقائي ونقاط الحضور)
> يتطلب ترقية المشروع إلى خطة **Blaze**.

```bash
npm --prefix functions install
npm run functions:build
firebase deploy --only functions
```

الدالتان المنشورتان:
- `gradeExamAttempt` — تُنفَّذ عند تسليم الطالب للامتحان: تصحّح الإجابات، تضيف النقاط، وتحدّث لوحة الشرف والإشعارات.
- `recordAttendance` — تُنفَّذ عند تسجيل الحضور: تضيف نقاط الحضور وإشعاراً للطالب.

### 6) أنشئ أول حساب أدمن
سجّل حساباً عادياً من صفحة `/register` ثم رقِّه:

```bash
npm --prefix functions install     # مرة واحدة
npm run admin:set -- user@example.com
# أو بمفتاح خدمة:  node scripts/set-admin.mjs user@example.com --key serviceAccount.json --project your-project
```

بعدها سجّل الخروج والدخول مرة أخرى لتطبيق الصلاحيات.

### 7) انشر الموقع
```bash
npm run deploy            # يبني الموقع والدوال ثم ينشر كل شيء
# أو الموقع فقط:
npm run deploy:hosting
```

---

## بنية المشروع

```
├── index.html                  # الصفحة الرئيسية (RTL، خط Cairo)
├── public/                     # الأيقونات، صور الكورسات، manifest
├── shared/examGrading.ts       # منطق التصحيح المشترك بين الواجهة والدوال
├── src/
│   ├── main.tsx / App.tsx      # نقطة الدخول والمسارات (تحميل كسول لكل صفحة)
│   ├── components/             # واجهات مشتركة: ui, layout, landing, player, admin
│   ├── contexts/               # المصادقة، الثيم، الإشعارات الفورية (Toast)
│   ├── hooks/                  # useAsync، useSiteSettings، useDebouncedValue…
│   ├── lib/
│   │   ├── backend.ts          # يختار Firebase أو المعاينة مرة واحدة
│   │   ├── db/                 # محوّل Firestore + محوّل المعاينة
│   │   ├── auth/ storage/      # محوّلات المصادقة والتخزين
│   │   ├── demo/               # البيانات التجريبية ومحاكاة Cloud Functions
│   │   └── validation.ts       # مخططات zod لكل النماذج
│   ├── pages/                  # public, auth, student, admin
│   ├── services/               # طبقة البيانات (كل استعلام/كتابة في مكان واحد)
│   └── types/models.ts         # نماذج البيانات
├── functions/                  # Cloud Functions (TypeScript)
├── firestore.rules             # قواعد الأمان
├── firestore.indexes.json      # الفهارس المركّبة
├── storage.rules               # قواعد التخزين
└── scripts/                    # توليد الصور، ترقية الأدمن
```

### المسارات
| النوع | المسارات |
|---|---|
| عامة | `/`، `/courses`، `/courses/:courseId`، `/login`، `/register` |
| الطالب | `/dashboard`، `/dashboard/profile`، `/dashboard/payments`، `/dashboard/attendance`، `/dashboard/leaderboard`، `/checkout/:courseId`، `/courses/:courseId/lectures/:lectureId`، `/exams/:examId`، `/exams/:examId/result/:attemptId` |
| الأدمن | `/admin`، `/admin/courses`، `/admin/courses/:courseId`، `/admin/exams`، `/admin/exams/:examId`، `/admin/payments`، `/admin/students`، `/admin/groups`، `/admin/settings` |

---

## الأوامر

| الأمر | الوظيفة |
|---|---|
| `npm run dev` | تشغيل خادم التطوير |
| `npm run build` | فحص الأنواع + بناء الإنتاج في `dist/` |
| `npm run preview` | معاينة نسخة الإنتاج |
| `npm run typecheck` | فحص TypeScript فقط |
| `npm run lint` | فحص ESLint |
| `npm run assets` | إعادة توليد الأيقونات وصور الغلاف من `.assets-src/` |
| `npm run functions:build` | بناء Cloud Functions |
| `npm run admin:set -- <email>` | ترقية حساب إلى أدمن |
| `npm run deploy` | بناء ونشر الموقع والدوال والقواعد |

---

## ملاحظات تشغيلية

- **فيديوهات يوتيوب:** استخدم فيديوهات **غير مدرجة (Unlisted)**. معرّف الفيديو يُحفظ في `lectureSecrets` ولا يصل للمتصفح إلا للمشتركين.
- **الامتحان مقفول** حتى يشاهد الطالب النسبة المطلوبة من فيديو المحاضرة (تُضبط لكل امتحان).
- **نقاط الطالب:** 10 نقاط لكل إجابة صحيحة + 25 نقطة إضافية للدرجة الكاملة، و5 نقاط لكل حضور. تُحسب مرة واحدة حسب أفضل نتيجة.
- **الخطة المجانية لـ Firebase** تكفي للتشغيل بدون الدوال، لكن التصحيح التلقائي ونقاط الحضور يحتاجان Cloud Functions (خطة Blaze).
- **وضع المعاينة** يحاكي الدوال محلياً، لذلك تتطابق النتائج مع الإنتاج لوجود منطق تصحيح واحد في `shared/examGrading.ts`.
