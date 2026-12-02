import type { DemoStore } from './engine';
import { DemoTimestamp } from './timestamp';
import { DEFAULT_PAYMENT_SETTINGS, DEFAULT_SETTINGS } from '@/lib/defaults';
import { ATTENDANCE_POINTS, gradeAttempt, type GradableKey, type GradableQuestion } from '@shared/examGrading';
import type {
  AppUser,
  AttendanceRecord,
  AttendanceSession,
  Course,
  CourseProgress,
  CourseSection,
  Exam,
  ExamAttempt,
  ExamProgress,
  Grade,
  Group,
  GroupMember,
  LeaderboardEntry,
  Lecture,
  LectureProgress,
  LectureSecret,
  PaymentRequest,
  Question,
  QuestionKey,
  Subscription,
  WatchState,
} from '@/types/models';

/* ───────────────────────────── حسابات المعاينة ───────────────────────────── */

export interface DemoAuthUser {
  uid: string;
  email: string;
  password: string;
  displayName: string;
}

export const DEMO_PASSWORD = 'Student@123';

export const DEMO_ADMIN: DemoAuthUser = {
  uid: 'admin-ramy',
  email: 'admin@el-shamy.demo',
  password: 'Admin@123',
  displayName: 'مستر رامي الشامي',
};

export const DEMO_STUDENT: DemoAuthUser = {
  uid: 'stu-ahmed',
  email: 'ahmed@student.demo',
  password: DEMO_PASSWORD,
  displayName: 'أحمد محمد عبد الرحمن',
};

interface SeedStudent {
  uid: string;
  name: string;
  email: string;
  grade: Grade;
  governorate: string;
  phone: string;
  parentPhone: string;
}

const STUDENTS: SeedStudent[] = [
  { uid: 'stu-ahmed', name: 'أحمد محمد عبد الرحمن', email: 'ahmed@student.demo', grade: 'third', governorate: 'القاهرة', phone: '01012345678', parentPhone: '01098765432' },
  { uid: 'stu-mariam', name: 'مريم طارق حسن', email: 'mariam@student.demo', grade: 'second', governorate: 'الإسكندرية', phone: '01123456789', parentPhone: '01198765432' },
  { uid: 'stu-omar', name: 'عمر خالد سعيد', email: 'omar@student.demo', grade: 'first', governorate: 'الجيزة', phone: '01234567890', parentPhone: '01298765432' },
  { uid: 'stu-nour', name: 'نور الهدى سامي', email: 'nour@student.demo', grade: 'third', governorate: 'الدقهلية', phone: '01555512345', parentPhone: '01555554321' },
  { uid: 'stu-youssef', name: 'يوسف أيمن فؤاد', email: 'youssef@student.demo', grade: 'third', governorate: 'الشرقية', phone: '01022334455', parentPhone: '01022334400' },
  { uid: 'stu-salma', name: 'سلمى حسام الدين', email: 'salma@student.demo', grade: 'third', governorate: 'المنوفية', phone: '01133445566', parentPhone: '01133445500' },
  { uid: 'stu-kareem', name: 'كريم وائل نبيل', email: 'kareem@student.demo', grade: 'second', governorate: 'القليوبية', phone: '01244556677', parentPhone: '01244556600' },
  { uid: 'stu-habiba', name: 'حبيبة شريف عادل', email: 'habiba@student.demo', grade: 'first', governorate: 'الغربية', phone: '01055667788', parentPhone: '01055667700' },
  { uid: 'stu-ziad', name: 'زياد طه محمود', email: 'ziad@student.demo', grade: 'third', governorate: 'أسيوط', phone: '01166778899', parentPhone: '01166778800' },
  { uid: 'stu-farida', name: 'فريدة مصطفى كامل', email: 'farida@student.demo', grade: 'second', governorate: 'بورسعيد', phone: '01277889900', parentPhone: '01277889911' },
  { uid: 'stu-hassan', name: 'حسن عبد الفتاح', email: 'hassan@student.demo', grade: 'third', governorate: 'سوهاج', phone: '01088990011', parentPhone: '01088990022' },
  { uid: 'stu-mai', name: 'مي عبد العزيز', email: 'mai@student.demo', grade: 'first', governorate: 'الإسماعيلية', phone: '01199001122', parentPhone: '01199001133' },
  { uid: 'stu-ibrahim', name: 'إبراهيم سعيد', email: 'ibrahim@student.demo', grade: 'third', governorate: 'كفر الشيخ', phone: '01200112233', parentPhone: '01200112244' },
  { uid: 'stu-aya', name: 'آية رمضان', email: 'aya@student.demo', grade: 'second', governorate: 'البحيرة', phone: '01011223344', parentPhone: '01011223355' },
  { uid: 'stu-mahmoud', name: 'محمود السيد', email: 'mahmoud@student.demo', grade: 'third', governorate: 'الفيوم', phone: '01122334455', parentPhone: '01122334466' },
];

export const DEMO_AUTH_USERS: DemoAuthUser[] = [DEMO_ADMIN, ...STUDENTS.map((s) => ({ uid: s.uid, email: s.email, password: DEMO_PASSWORD, displayName: s.name }))];

/* ───────────────────────────── بيانات المحتوى ───────────────────────────── */

const DAY = 86_400_000;
const HOUR = 3_600_000;
const base = Date.now();
const ts = (days = 0, hours = 0) => DemoTimestamp.fromMillis(base + days * DAY + hours * HOUR);

interface SeedLecture {
  id: string;
  title: string;
  description: string;
  duration: number;
  videoId: string;
  preview?: boolean;
  examId?: string;
  attachments?: Array<{ name: string; url: string; type: 'pdf' | 'image'; size?: number }>;
}

interface SeedSection {
  id: string;
  title: string;
  description: string;
  lectures: SeedLecture[];
}

interface SeedCourse {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  grade: Course['grade'];
  price: number;
  imageUrl: string;
  subscriptionType: Course['subscriptionType'];
  durationMonths: number;
  order: number;
  features: string[];
  sections: SeedSection[];
}

const COURSES: SeedCourse[] = [
  {
    id: 'course-3rd',
    title: 'فيزياء الصف الثالث الثانوي — الترم الأول',
    subtitle: 'الكهربية التيارية والتأثير المغناطيسي',
    description:
      'شرح تفصيلي ومبسّط لمنهج الترم الأول كاملاً: الكهربية التيارية وقانونا كيرشوف، ثم التأثير المغناطيسي للتيار وأجهزة القياس. كل محاضرة يتبعها امتحان إلكتروني وملزمة PDF، مع متابعة مستمرة لتقدّمك.',
    grade: 'third',
    price: 350,
    imageUrl: '/images/course-electricity.webp',
    subscriptionType: 'term',
    durationMonths: 4,
    order: 1,
    features: ['شرح كامل للباب الأول والثاني', 'امتحان إلكتروني بعد كل محاضرة', 'ملازم PDF لكل محاضرة', 'متابعة مستمرة وتقييم أسبوعي'],
    sections: [
      {
        id: 'sec-3-1',
        title: 'الباب الأول: الكهربية التيارية',
        description: 'التيار الكهربائي، قانون أوم، وقانونا كيرشوف.',
        lectures: [
          {
            id: 'lec-3-1-1',
            title: 'التيار الكهربائي وقانون أوم',
            description: 'تعريف شدة التيار، فرق الجهد، المقاومة الكهربية، وقانون أوم مع تطبيقات.',
            duration: 42,
            videoId: 'K07Zu9omSVc',
            examId: 'exam-3-1',
            attachments: [
              { name: 'ملزمة المحاضرة الأولى.pdf', url: 'https://example.com/demo/lecture-notes.pdf', type: 'pdf', size: 248_000 },
              { name: 'ملخص قوانين الباب الأول.webp', url: 'https://example.com/demo/formulas.webp', type: 'image', size: 84_000 },
            ],
          },
          {
            id: 'lec-3-1-2',
            title: 'توصيل المقاومات وقانونا كيرشوف',
            description: 'التوصيل على التوالي والتوازي، وحل مسائل كيرشوف خطوة بخطوة.',
            duration: 55,
            videoId: 'LMz3GQndrsA',
            attachments: [{ name: 'ملزمة المحاضرة الثانية.pdf', url: 'https://example.com/demo/lecture-notes.pdf', type: 'pdf', size: 312_000 }],
          },
          {
            id: 'lec-3-1-3',
            title: 'القدرة والطاقة الكهربية',
            description: 'حساب القدرة المستهلكة والطاقة الكهربية وتطبيقاتها.',
            duration: 48,
            videoId: 'J_TSfCW1P4g',
          },
        ],
      },
      {
        id: 'sec-3-2',
        title: 'الباب الثاني: التأثير المغناطيسي للتيار',
        description: 'المجال المغناطيسي وقوة لورنتز.',
        lectures: [
          {
            id: 'lec-3-2-1',
            title: 'المجال المغناطيسي لسلك مستقيم',
            description: 'الفيض المغناطيسي وكثافة الفيض لسلك مستقيم وملف دائري.',
            duration: 50,
            videoId: 'K07Zu9omSVc',
          },
          {
            id: 'lec-3-2-2',
            title: 'القوة المغناطيسية وقوة لورنتز',
            description: 'تأثير المجال المغناطيسي على شحنة متحركة وسلك يمر به تيار.',
            duration: 46,
            videoId: 'LMz3GQndrsA',
          },
        ],
      },
    ],
  },
  {
    id: 'course-2nd',
    title: 'فيزياء الصف الثاني الثانوي — الترم الأول',
    subtitle: 'الحركة الموجية والضوء',
    description:
      'منهج الترم الأول للصف الثاني الثانوي بشرح مبسّط وتدريب عملي: الحركة الاهتزازية والموجية، ثم انعكاس وانكسار الضوء والعدسات. يشمل امتحانات إلكترونية وملازم لكل محاضرة.',
    grade: 'second',
    price: 300,
    imageUrl: '/images/course-optics.webp',
    subscriptionType: 'monthly',
    durationMonths: 1,
    order: 2,
    features: ['شرح الحركة الاهتزازية والموجية', 'تجارب مصوّرة للضوء والعدسات', 'امتحانات إلكترونية بتصحيح فوري', 'اشتراك شهري مرن'],
    sections: [
      {
        id: 'sec-2-1',
        title: 'الوحدة الأولى: الحركة الاهتزازية',
        description: 'البندول البسيط والحركة التوافقية.',
        lectures: [
          {
            id: 'lec-2-1-1',
            title: 'الحركة الاهتزازية',
            description: 'مفهوم الحركة الاهتزازية، الإزاحة، السعة، والزمن الدوري.',
            duration: 45,
            videoId: 'H-wHQyjdaOQ',
            examId: 'exam-2-1',
            attachments: [{ name: 'ملزمة الحركة الاهتزازية.pdf', url: 'https://example.com/demo/lecture-notes.pdf', type: 'pdf', size: 220_000 }],
          },
          {
            id: 'lec-2-1-2',
            title: 'الحركة الموجية',
            description: 'الموجات الميكانيكية وخصائصها.',
            duration: 40,
            videoId: 'Ah_rF76wMIY',
          },
        ],
      },
      {
        id: 'sec-2-2',
        title: 'الوحدة الثانية: الضوء',
        description: 'انعكاس وانكسار الضوء وتطبيقاتهما.',
        lectures: [
          {
            id: 'lec-2-2-1',
            title: 'انعكاس وانكسار الضوء',
            description: 'قوانين الانعكاس والانكسار ومعامل الانكسار.',
            duration: 52,
            videoId: 'MNpm18nG_so',
          },
          {
            id: 'lec-2-2-2',
            title: 'العدسات والمرايا',
            description: 'تكوين الصور في العدسات والمرايا وحالاتها.',
            duration: 47,
            videoId: 'H-wHQyjdaOQ',
          },
        ],
      },
    ],
  },
  {
    id: 'course-1st',
    title: 'فيزياء الصف الأول الثانوي — الترم الأول',
    subtitle: 'القياس الفيزيائي والحركة',
    description:
      'بداية قوية في الفيزياء: القياس الفيزيائي والنظام الدولي للوحدات وصيغة الأبعاد، ثم الحركة في خط مستقيم والسقوط الحر. مناسب لطلاب أولى ثانوي بنظام البكالوريا.',
    grade: 'first',
    price: 250,
    imageUrl: '/images/course-atom.webp',
    subscriptionType: 'term',
    durationMonths: 4,
    order: 3,
    features: ['تأسيس من الصفر', 'القدمة ذات الورنية عملياً', 'امتحان بعد كل محاضرة', 'ملازم وتمارين محلولة'],
    sections: [
      {
        id: 'sec-1-1',
        title: 'الباب الأول: القياس الفيزيائي',
        description: 'وحدات القياس وصيغة الأبعاد.',
        lectures: [
          {
            id: 'lec-1-1-1',
            title: 'القياس الفيزيائي والنظام الدولي',
            description: 'مفهوم القياس، الوحدات الأساسية، والقدمة ذات الورنية.',
            duration: 50,
            videoId: 'ZZHw3DXz8Ho',
            preview: true,
            examId: 'exam-1-1',
            attachments: [{ name: 'ملزمة القياس الفيزيائي.pdf', url: 'https://example.com/demo/lecture-notes.pdf', type: 'pdf', size: 205_000 }],
          },
          {
            id: 'lec-1-1-2',
            title: 'صيغة الأبعاد',
            description: 'استنتاج صيغة الأبعاد لأي كمية فيزيائية.',
            duration: 38,
            videoId: '6LTQAKZHBI8',
          },
        ],
      },
      {
        id: 'sec-1-2',
        title: 'الباب الثاني: الحركة',
        description: 'الحركة في خط مستقيم والسقوط الحر.',
        lectures: [
          {
            id: 'lec-1-2-1',
            title: 'الحركة في خط مستقيم',
            description: 'السرعة والتسارع ومنحنيات الحركة.',
            duration: 44,
            videoId: 'ZZHw3DXz8Ho',
          },
          {
            id: 'lec-1-2-2',
            title: 'السقوط الحر',
            description: 'حركة المقذوفات رأسياً وتطبيقاتها.',
            duration: 41,
            videoId: '6LTQAKZHBI8',
          },
        ],
      },
    ],
  },
  {
    id: 'course-foundation',
    title: 'كورس التأسيس في الفيزياء',
    subtitle: 'أساسيات الرياضيات ومهارات حل المسائل',
    description:
      'كورس تأسيسي لكل صفوف الثانوي: الوحدات والتحويلات، الرسم البياني، ومهارات تحليل المسائل الفيزيائية. مثالي قبل بدء المنهج أو لمن يشعر بضعف في الأساسيات.',
    grade: 'all',
    price: 200,
    imageUrl: '/images/course-foundation.webp',
    subscriptionType: 'monthly',
    durationMonths: 1,
    order: 4,
    features: ['مناسب لكل صفوف الثانوي', 'تأسيس في الرياضيات الفيزيائية', 'تدريب على حل المسائل', 'اشتراك شهري مرن'],
    sections: [
      {
        id: 'sec-f-1',
        title: 'أساسيات الرياضيات للفيزياء',
        description: 'الوحدات والتحويلات والرسم البياني.',
        lectures: [
          {
            id: 'lec-f-1-1',
            title: 'الوحدات والتحويلات',
            description: 'التعامل مع الوحدات والتحويل بينها بثقة.',
            duration: 35,
            videoId: 'MNpm18nG_so',
            preview: true,
            examId: 'exam-f-1',
          },
          {
            id: 'lec-f-1-2',
            title: 'الرسم البياني',
            description: 'قراءة واستنتاج المعلومات من الرسوم البيانية.',
            duration: 33,
            videoId: 'Ah_rF76wMIY',
          },
        ],
      },
      {
        id: 'sec-f-2',
        title: 'مهارات حل المسائل',
        description: 'خطوات تحليل المسألة الفيزيائية.',
        lectures: [
          {
            id: 'lec-f-2-1',
            title: 'تحليل المسألة خطوة بخطوة',
            description: 'من قراءة المسألة إلى كتابة الحل النهائي.',
            duration: 30,
            videoId: 'MNpm18nG_so',
          },
        ],
      },
    ],
  },
];

interface SeedQuestion {
  text: string;
  type: 'mcq' | 'true_false';
  options: string[];
  correct: number;
  explanation: string;
}

interface SeedExam {
  id: string;
  courseId: string;
  lectureId: string;
  title: string;
  description: string;
  durationMinutes: number;
  attemptsAllowed: number;
  minWatchPercent: number;
  passPercent: number;
  revealAnswers: boolean;
  questions: SeedQuestion[];
}

const TF = ['صح', 'خطأ'];

const EXAMS: SeedExam[] = [
  {
    id: 'exam-3-1',
    courseId: 'course-3rd',
    lectureId: 'lec-3-1-1',
    title: 'امتحان المحاضرة الأولى: التيار الكهربائي وقانون أوم',
    description: 'اختبر فهمك للتيار الكهربائي وقانون أوم والمقاومة النوعية.',
    durationMinutes: 10,
    attemptsAllowed: 2,
    minWatchPercent: 50,
    passPercent: 50,
    revealAnswers: true,
    questions: [
      {
        text: 'شدة التيار المار في موصل 2 أمبير، فإذا مرت شحنة مقدارها 6 كولوم خلال الموصل، فإن زمن مرورها يساوي:',
        type: 'mcq',
        options: ['3 ثوانٍ', '12 ثانية', 'ثُلث ثانية', '6 ثوانٍ'],
        correct: 0,
        explanation: 'من العلاقة I = Q / t فإن t = Q / I = 6 ÷ 2 = 3 ثوانٍ.',
      },
      {
        text: 'مقاومة موصل 5 أوم يمر بها تيار شدته 2 أمبير، فإن فرق الجهد بين طرفيها يساوي:',
        type: 'mcq',
        options: ['2.5 فولت', '10 فولت', '7 فولت', '20 فولت'],
        correct: 1,
        explanation: 'طبقاً لقانون أوم V = I × R = 2 × 5 = 10 فولت.',
      },
      {
        text: 'المقاومة النوعية لمادة تتوقف على طول الموصل ومساحة مقطعه.',
        type: 'true_false',
        options: TF,
        correct: 1,
        explanation: 'خطأ؛ المقاومة النوعية تعتمد على نوع المادة ودرجة الحرارة فقط.',
      },
      {
        text: 'قانون أوم يطبق على جميع الموصلات دون استثناء.',
        type: 'true_false',
        options: TF,
        correct: 1,
        explanation: 'خطأ؛ لا يطبق على الموصلات اللاأومية مثل الفولتميتر الحراري.',
      },
      {
        text: 'عند توصيل مقاومتين 4 أوم و 6 أوم على التوازي، فإن المقاومة المكافئة تساوي:',
        type: 'mcq',
        options: ['10 أوم', '2.4 أوم', '5 أوم', '1.5 أوم'],
        correct: 1,
        explanation: 'المقاومة المكافئة للتوازي = (4 × 6) ÷ (4 + 6) = 2.4 أوم.',
      },
    ],
  },
  {
    id: 'exam-2-1',
    courseId: 'course-2nd',
    lectureId: 'lec-2-1-1',
    title: 'امتحان الحركة الاهتزازية',
    description: 'أسئلة على الإزاحة والسعة والزمن الدوري.',
    durationMinutes: 8,
    attemptsAllowed: 1,
    minWatchPercent: 50,
    passPercent: 50,
    revealAnswers: true,
    questions: [
      {
        text: 'يكون الجسم المهتز في موضع الاتزان عندما:',
        type: 'mcq',
        options: ['تكون قوة الإرجاع صفراً', 'تكون الإزاحة أقصى ما يمكن', 'تكون السرعة صفراً', 'تكون العجلة أكبر ما يمكن'],
        correct: 0,
        explanation: 'عند موضع الاتزان تنعدم قوة الإرجاع وتكون السرعة عظمى.',
      },
      {
        text: 'الزمن الدوري للبندول البسيط يعتمد على:',
        type: 'mcq',
        options: ['كتلة البندول فقط', 'طول البندول وعجلة الجاذبية', 'سعة الاهتزاز فقط', 'سرعة البندول عند الاتزان'],
        correct: 1,
        explanation: 'الزمن الدوري T = 2π√(L/g) يعتمد على الطول وعجلة الجاذبية.',
      },
      {
        text: 'السرعة القصوى للجسم المهتز تتحقق عند موضع الاتزان.',
        type: 'true_false',
        options: TF,
        correct: 0,
        explanation: 'صح؛ عند موضع الاتزان تكون طاقة الحركة عظمى.',
      },
      {
        text: 'طاقة الحركة للجسم المهتز تكون عظمى عند أقصى إزاحة.',
        type: 'true_false',
        options: TF,
        correct: 1,
        explanation: 'خطأ؛ عند أقصى إزاحة تكون السرعة صفراً وتكون طاقة الوضع عظمى.',
      },
    ],
  },
  {
    id: 'exam-1-1',
    courseId: 'course-1st',
    lectureId: 'lec-1-1-1',
    title: 'امتحان القياس الفيزيائي',
    description: 'أسئلة على الوحدات والقياس وصيغة الأبعاد.',
    durationMinutes: 8,
    attemptsAllowed: 1,
    minWatchPercent: 50,
    passPercent: 50,
    revealAnswers: true,
    questions: [
      {
        text: 'وحدة قياس شدة التيار الكهربائي في النظام الدولي للوحدات هي:',
        type: 'mcq',
        options: ['الفولت', 'الأمبير', 'الأوم', 'الكولوم'],
        correct: 1,
        explanation: 'شدة التيار من الكميات الأساسية ووحدتها الأمبير.',
      },
      {
        text: 'تُستخدم القدمه ذات الورنية في قياس:',
        type: 'mcq',
        options: ['الكتلة', 'درجة الحرارة', 'الأطوال بدقة عالية', 'الزمن'],
        correct: 2,
        explanation: 'القدمة ذات الورنية تقيس الأبعاد الخارجية والداخلية بدقة أعلى من المسطرة.',
      },
      {
        text: 'صيغة الأبعاد للسرعة هي L T⁻¹.',
        type: 'true_false',
        options: TF,
        correct: 0,
        explanation: 'صح؛ السرعة = مسافة ÷ زمن، إذن L T⁻¹.',
      },
      {
        text: 'القياس الفيزيائي هو مقارنة كمية مجهولة بكمية أخرى من نفس النوع تُسمّى وحدة القياس.',
        type: 'true_false',
        options: TF,
        correct: 0,
        explanation: 'صح؛ هذا هو تعريف القياس الفيزيائي.',
      },
    ],
  },
  {
    id: 'exam-f-1',
    courseId: 'course-foundation',
    lectureId: 'lec-f-1-1',
    title: 'امتحان التأسيس: الوحدات والتحويلات',
    description: 'أسئلة سريعة على التحويلات والكثافة والرسم البياني.',
    durationMinutes: 6,
    attemptsAllowed: 1,
    minWatchPercent: 50,
    passPercent: 50,
    revealAnswers: true,
    questions: [
      {
        text: 'لتحويل 2 متر إلى سنتيمتر نضرب في:',
        type: 'mcq',
        options: ['10', '100', '1000', '0.01'],
        correct: 1,
        explanation: 'المتر = 100 سنتيمتر، إذن 2 متر = 200 سم.',
      },
      {
        text: 'الكثافة تساوي الكتلة مقسومة على الحجم.',
        type: 'true_false',
        options: TF,
        correct: 0,
        explanation: 'صح؛ ρ = m / V.',
      },
      {
        text: 'ميل الخط المستقيم في الرسم البياني (المسافة – الزمن) يعبّر عن:',
        type: 'mcq',
        options: ['السرعة', 'التسارع', 'القوة', 'الطاقة'],
        correct: 0,
        explanation: 'الميل = التغير في المسافة ÷ التغير في الزمن = السرعة.',
      },
    ],
  },
];

/* ───────────────────────────── بناء البيانات ───────────────────────────── */

function read<T>(store: DemoStore, path: string): T {
  return store.get(path) as unknown as T;
}

export function seedDemoData(store: DemoStore): void {
  const examPoints = new Map<string, number>();
  const addExamPoints = (uid: string, points: number) => {
    examPoints.set(uid, (examPoints.get(uid) ?? 0) + points);
  };
  const attendanceCount = new Map<string, number>();

  /* الإعدادات */
  store.put('settings/site', { ...DEFAULT_SETTINGS, updatedAt: ts(-30) });
  store.put('settings/payment', { ...DEFAULT_PAYMENT_SETTINGS, updatedAt: ts(-30) });

  /* المستخدمون */
  store.put('users/admin-ramy', {
    uid: 'admin-ramy',
    name: 'مستر رامي الشامي',
    nameLower: 'مستر رامي الشامي',
    email: DEMO_ADMIN.email,
    phone: '01000000000',
    parentPhone: '01000000001',
    grade: 'third',
    governorate: 'القاهرة',
    role: 'admin',
    blocked: false,
    deviceId: null,
    deviceLabel: null,
    deviceUpdatedAt: null,
    deviceResetAt: null,
    points: 0,
    examPoints: 0,
    attendancePoints: 0,
    createdAt: ts(-400),
    updatedAt: ts(-1),
  } satisfies AppUser);

  STUDENTS.forEach((student, index) => {
    const user: AppUser = {
      uid: student.uid,
      name: student.name,
      nameLower: student.name,
      email: student.email,
      phone: student.phone,
      parentPhone: student.parentPhone,
      grade: student.grade,
      governorate: student.governorate,
      role: 'student',
      blocked: false,
      deviceId: null,
      deviceLabel: null,
      deviceUpdatedAt: null,
      deviceResetAt: null,
      points: 0,
      examPoints: 0,
      attendancePoints: 0,
      createdAt: ts(-120 + index * 3),
      updatedAt: ts(-2),
    };
    store.put(`users/${student.uid}`, user);
  });

  /* الكورسات والأقسام والمحاضرات */
  for (const course of COURSES) {
    const lecturesCount = course.sections.reduce((sum, section) => sum + section.lectures.length, 0);
    const courseDoc: Course = {
      id: course.id,
      title: course.title,
      subtitle: course.subtitle,
      description: course.description,
      grade: course.grade,
      price: course.price,
      imageUrl: course.imageUrl,
      subscriptionType: course.subscriptionType,
      durationMonths: course.durationMonths,
      features: course.features,
      published: true,
      order: course.order,
      sectionsCount: course.sections.length,
      lecturesCount,
      createdAt: ts(-90),
      updatedAt: ts(-3),
    };
    store.put(`courses/${course.id}`, courseDoc);

    course.sections.forEach((section, sIndex) => {
      const sectionDoc: CourseSection = {
        id: section.id,
        courseId: course.id,
        title: section.title,
        description: section.description,
        order: sIndex,
        createdAt: ts(-90),
        updatedAt: ts(-3),
      };
      store.put(`courses/${course.id}/sections/${section.id}`, sectionDoc);

      section.lectures.forEach((lecture, lIndex) => {
        const lectureDoc: Lecture = {
          id: lecture.id,
          courseId: course.id,
          sectionId: section.id,
          title: lecture.title,
          description: lecture.description,
          order: lIndex,
          durationMinutes: lecture.duration,
          isPreview: Boolean(lecture.preview),
          hasExam: Boolean(lecture.examId),
          examId: lecture.examId ?? null,
          attachmentsCount: lecture.attachments?.length ?? 0,
          createdAt: ts(-80),
          updatedAt: ts(-3),
        };
        store.put(`courses/${course.id}/lectures/${lecture.id}`, lectureDoc);

        const secret: LectureSecret = {
          id: lecture.id,
          courseId: course.id,
          lectureId: lecture.id,
          videoId: lecture.videoId,
          attachments: (lecture.attachments ?? []).map((file, index) => ({
            id: `${lecture.id}-att-${index + 1}`,
            name: file.name,
            url: file.url,
            type: file.type,
            size: file.size,
          })),
          updatedAt: ts(-3),
        };
        store.put(`lectureSecrets/${lecture.id}`, secret);
      });
    });
  }

  /* الامتحانات والأسئلة */
  const examById = new Map<string, SeedExam>();
  const gradableByExam = new Map<string, { questions: GradableQuestion[]; keys: Record<string, GradableKey> }>();

  for (const exam of EXAMS) {
    examById.set(exam.id, exam);
    const questions: GradableQuestion[] = [];
    const keys: Record<string, GradableKey> = {};
    let totalMarks = 0;

    exam.questions.forEach((question, index) => {
      const id = `q-${exam.id}-${String(index + 1).padStart(2, '0')}`;
      const marks = 1;
      totalMarks += marks;
      const questionDoc: Question = {
        id,
        examId: exam.id,
        text: question.text,
        type: question.type,
        options: question.options,
        marks,
        order: index,
        createdAt: ts(-70),
        updatedAt: ts(-70),
      };
      const keyDoc: QuestionKey = { id, examId: exam.id, correctIndex: question.correct, explanation: question.explanation };
      store.put(`exams/${exam.id}/questions/${id}`, questionDoc);
      store.put(`exams/${exam.id}/answerKeys/${id}`, keyDoc);
      questions.push({ id, text: question.text, type: question.type, options: question.options, marks });
      keys[id] = { correctIndex: question.correct, explanation: question.explanation };
    });

    gradableByExam.set(exam.id, { questions, keys });

    const examDoc: Exam = {
      id: exam.id,
      courseId: exam.courseId,
      lectureId: exam.lectureId,
      title: exam.title,
      description: exam.description,
      durationMinutes: exam.durationMinutes,
      attemptsAllowed: exam.attemptsAllowed,
      minWatchPercent: exam.minWatchPercent,
      passPercent: exam.passPercent,
      questionCount: exam.questions.length,
      totalMarks,
      revealAnswers: exam.revealAnswers,
      published: true,
      stats: { submissions: 0, sumScore: 0, avgScore: 0, passCount: 0 },
      createdAt: ts(-70),
      updatedAt: ts(-70),
    };
    store.put(`exams/${exam.id}`, examDoc);
  }

  /* محاولات امتحانات مُصحَّحة */
  const seededAttempts: Array<{ uid: string; examId: string; correct: number; daysAgo: number }> = [
    { uid: 'stu-youssef', examId: 'exam-3-1', correct: 5, daysAgo: 9 },
    { uid: 'stu-ziad', examId: 'exam-3-1', correct: 5, daysAgo: 8 },
    { uid: 'stu-salma', examId: 'exam-3-1', correct: 4, daysAgo: 7 },
    { uid: 'stu-ibrahim', examId: 'exam-3-1', correct: 4, daysAgo: 6 },
    { uid: 'stu-ahmed', examId: 'exam-3-1', correct: 3, daysAgo: 5 },
    { uid: 'stu-nour', examId: 'exam-3-1', correct: 3, daysAgo: 4 },
    { uid: 'stu-hassan', examId: 'exam-3-1', correct: 2, daysAgo: 3 },
    { uid: 'stu-mahmoud', examId: 'exam-3-1', correct: 1, daysAgo: 2 },
    { uid: 'stu-farida', examId: 'exam-2-1', correct: 4, daysAgo: 6 },
    { uid: 'stu-mariam', examId: 'exam-2-1', correct: 3, daysAgo: 5 },
    { uid: 'stu-aya', examId: 'exam-2-1', correct: 2, daysAgo: 3 },
    { uid: 'stu-habiba', examId: 'exam-1-1', correct: 3, daysAgo: 4 },
    { uid: 'stu-omar', examId: 'exam-1-1', correct: 2, daysAgo: 3 },
  ];

  const examStats = new Map<string, { submissions: number; sumScore: number; passCount: number }>();
  const leaderboards = new Map<string, Map<string, LeaderboardEntry>>();

  for (const item of seededAttempts) {
    const exam = examById.get(item.examId);
    const gradable = gradableByExam.get(item.examId);
    if (!exam || !gradable) continue;
    const student = STUDENTS.find((s) => s.uid === item.uid);
    if (!student) continue;

    const ordered = [...gradable.questions].sort((a, b) => a.id.localeCompare(b.id));
    const answers: Record<string, number> = {};
    ordered.forEach((question, index) => {
      const correctIndex = gradable.keys[question.id].correctIndex;
      answers[question.id] = index < item.correct ? correctIndex : (correctIndex + 1) % question.options.length;
    });

    const result = gradeAttempt(gradable.questions, gradable.keys, answers, exam.passPercent, exam.revealAnswers);
    const attemptId = `${item.uid}_${item.examId}_1`;
    const startedAt = ts(-item.daysAgo, -1);
    const attempt: ExamAttempt = {
      id: attemptId,
      uid: item.uid,
      examId: item.examId,
      courseId: exam.courseId,
      attemptNumber: 1,
      status: 'graded',
      answers,
      startedAt,
      expiresAt: DemoTimestamp.fromMillis(startedAt.toMillis() + exam.durationMinutes * 60_000),
      submittedAt: ts(-item.daysAgo, -1),
      gradedAt: ts(-item.daysAgo, -1),
      score: result.earnedMarks,
      correctCount: result.correctCount,
      totalQuestions: result.totalQuestions,
      earnedMarks: result.earnedMarks,
      totalMarks: result.totalMarks,
      scorePercent: result.scorePercent,
      passed: result.passed,
      pointsAwarded: result.points,
      review: result.review,
    };
    store.put(`examAttempts/${attemptId}`, attempt);

    const progress: ExamProgress = {
      id: `${item.uid}_${item.examId}`,
      uid: item.uid,
      examId: item.examId,
      courseId: exam.courseId,
      attemptsUsed: 1,
      bestScore: result.scorePercent,
      bestPoints: result.points,
      lastScore: result.scorePercent,
      lastAttemptId: attemptId,
      updatedAt: ts(-item.daysAgo),
    };
    store.put(`examProgress/${progress.id}`, progress);

    const stats = examStats.get(item.examId) ?? { submissions: 0, sumScore: 0, passCount: 0 };
    stats.submissions += 1;
    stats.sumScore += result.scorePercent;
    if (result.passed) stats.passCount += 1;
    examStats.set(item.examId, stats);

    const courseBoard = leaderboards.get(exam.courseId) ?? new Map<string, LeaderboardEntry>();
    courseBoard.set(item.uid, {
      id: item.uid,
      uid: item.uid,
      name: student.name,
      grade: student.grade,
      points: result.points,
      examsCount: 1,
      updatedAt: ts(-item.daysAgo),
    });
    leaderboards.set(exam.courseId, courseBoard);
    addExamPoints(item.uid, result.points);
  }

  for (const [examId, stats] of examStats) {
    store.put(`exams/${examId}`, {
      ...read<Exam>(store, `exams/${examId}`),
      stats: {
        submissions: stats.submissions,
        sumScore: stats.sumScore,
        avgScore: Math.round(stats.sumScore / stats.submissions),
        passCount: stats.passCount,
      },
    });
  }

  for (const [courseId, board] of leaderboards) {
    for (const entry of board.values()) {
      store.put(`leaderboards/${courseId}/students/${entry.uid}`, entry);
    }
  }

  /* التقدّم */
  const seedProgress = (uid: string, courseId: string, lectureId: string, duration: number, watched: number, position: number, daysAgo: number) => {
    const percent = Math.min(100, Math.round((watched / duration) * 100));
    const progress: LectureProgress = {
      id: `${uid}_${lectureId}`,
      uid,
      courseId,
      lectureId,
      watchedSeconds: watched,
      lastPosition: position,
      duration,
      percent,
      completed: percent >= 90,
      updatedAt: ts(-daysAgo),
    };
    store.put(`progress/${progress.id}`, progress);
    return progress;
  };

  seedProgress('stu-ahmed', 'course-3rd', 'lec-3-1-1', 2500, 2500, 2500, 6);
  const ahmedSecond = seedProgress('stu-ahmed', 'course-3rd', 'lec-3-1-2', 3300, 2046, 75, 1);
  seedProgress('stu-nour', 'course-3rd', 'lec-3-1-1', 2500, 2500, 2500, 5);
  seedProgress('stu-youssef', 'course-3rd', 'lec-3-1-1', 2500, 2500, 2500, 10);
  seedProgress('stu-youssef', 'course-3rd', 'lec-3-1-2', 3300, 3300, 3300, 9);
  seedProgress('stu-ziad', 'course-3rd', 'lec-3-1-1', 2500, 2500, 2500, 9);
  seedProgress('stu-salma', 'course-3rd', 'lec-3-1-1', 2500, 2500, 2500, 8);
  seedProgress('stu-ibrahim', 'course-3rd', 'lec-3-1-1', 2500, 2500, 2500, 7);
  seedProgress('stu-hassan', 'course-3rd', 'lec-3-1-1', 2500, 1500, 1500, 4);
  seedProgress('stu-mahmoud', 'course-3rd', 'lec-3-1-1', 2500, 1300, 1300, 3);
  seedProgress('stu-mariam', 'course-2nd', 'lec-2-1-1', 2700, 2700, 2700, 6);
  seedProgress('stu-mariam', 'course-2nd', 'lec-2-1-2', 2400, 840, 420, 2);
  seedProgress('stu-farida', 'course-2nd', 'lec-2-1-1', 2700, 2700, 2700, 7);
  seedProgress('stu-aya', 'course-2nd', 'lec-2-1-1', 2700, 1400, 1400, 4);
  seedProgress('stu-omar', 'course-1st', 'lec-1-1-1', 3000, 3000, 3000, 4);
  seedProgress('stu-omar', 'course-1st', 'lec-1-1-2', 2280, 500, 300, 1);
  seedProgress('stu-habiba', 'course-1st', 'lec-1-1-1', 3000, 3000, 3000, 5);

  const seedCourseProgress = (uid: string, courseId: string, completed: number, total: number, lastLectureId: string, position: number, daysAgo: number) => {
    const progress: CourseProgress = {
      id: `${uid}_${courseId}`,
      uid,
      courseId,
      completedLectures: completed,
      totalLectures: total,
      percent: total > 0 ? Math.round((completed / total) * 100) : 0,
      lastLectureId,
      lastPosition: position,
      updatedAt: ts(-daysAgo),
    };
    store.put(`courseProgress/${progress.id}`, progress);
  };

  seedCourseProgress('stu-ahmed', 'course-3rd', 1, 5, 'lec-3-1-2', 75, 1);
  seedCourseProgress('stu-nour', 'course-3rd', 1, 5, 'lec-3-1-1', 2500, 5);
  seedCourseProgress('stu-youssef', 'course-3rd', 2, 5, 'lec-3-1-2', 3300, 9);
  seedCourseProgress('stu-ziad', 'course-3rd', 1, 5, 'lec-3-1-1', 2500, 9);
  seedCourseProgress('stu-salma', 'course-3rd', 1, 5, 'lec-3-1-1', 2500, 8);
  seedCourseProgress('stu-ibrahim', 'course-3rd', 1, 5, 'lec-3-1-1', 2500, 7);
  seedCourseProgress('stu-hassan', 'course-3rd', 0, 5, 'lec-3-1-1', 1500, 4);
  seedCourseProgress('stu-mahmoud', 'course-3rd', 0, 5, 'lec-3-1-1', 1300, 3);
  seedCourseProgress('stu-mariam', 'course-2nd', 1, 4, 'lec-2-1-2', 420, 2);
  seedCourseProgress('stu-farida', 'course-2nd', 1, 4, 'lec-2-1-1', 2700, 7);
  seedCourseProgress('stu-aya', 'course-2nd', 0, 4, 'lec-2-1-1', 1400, 4);
  seedCourseProgress('stu-omar', 'course-1st', 1, 4, 'lec-1-1-2', 300, 1);
  seedCourseProgress('stu-habiba', 'course-1st', 1, 4, 'lec-1-1-1', 3000, 5);

  const watch: WatchState = {
    id: 'stu-ahmed',
    uid: 'stu-ahmed',
    courseId: 'course-3rd',
    lectureId: ahmedSecond.lectureId,
    position: 75,
    duration: ahmedSecond.duration,
    updatedAt: ts(-1),
  };
  store.put('watchState/stu-ahmed', watch);

  /* الاشتراكات وطلبات الدفع */
  const subscriptions: Array<{ uid: string; courseId: string; endDays: number; source: Subscription['source']; paymentId: string | null }> = [
    { uid: 'stu-ahmed', courseId: 'course-3rd', endDays: 110, source: 'payment', paymentId: 'pay-3' },
    { uid: 'stu-nour', courseId: 'course-3rd', endDays: 95, source: 'payment', paymentId: 'pay-8' },
    { uid: 'stu-youssef', courseId: 'course-3rd', endDays: 100, source: 'payment', paymentId: null },
    { uid: 'stu-salma', courseId: 'course-3rd', endDays: 88, source: 'payment', paymentId: null },
    { uid: 'stu-ziad', courseId: 'course-3rd', endDays: 120, source: 'manual', paymentId: null },
    { uid: 'stu-hassan', courseId: 'course-3rd', endDays: 70, source: 'payment', paymentId: null },
    { uid: 'stu-ibrahim', courseId: 'course-3rd', endDays: 64, source: 'payment', paymentId: null },
    { uid: 'stu-mahmoud', courseId: 'course-3rd', endDays: 55, source: 'payment', paymentId: null },
    { uid: 'stu-mariam', courseId: 'course-2nd', endDays: 20, source: 'payment', paymentId: 'pay-4' },
    { uid: 'stu-farida', courseId: 'course-2nd', endDays: 24, source: 'payment', paymentId: null },
    { uid: 'stu-aya', courseId: 'course-2nd', endDays: 12, source: 'payment', paymentId: null },
    { uid: 'stu-kareem', courseId: 'course-2nd', endDays: -6, source: 'payment', paymentId: null },
    { uid: 'stu-omar', courseId: 'course-1st', endDays: 5, source: 'payment', paymentId: 'pay-5' },
    { uid: 'stu-habiba', courseId: 'course-1st', endDays: 100, source: 'manual', paymentId: null },
    { uid: 'stu-mai', courseId: 'course-1st', endDays: 90, source: 'payment', paymentId: null },
  ];

  for (const item of subscriptions) {
    const student = STUDENTS.find((s) => s.uid === item.uid);
    const course = COURSES.find((c) => c.id === item.courseId);
    if (!student || !course) continue;
    const expired = item.endDays < 0;
    const subscription: Subscription = {
      id: `${item.uid}_${item.courseId}`,
      uid: item.uid,
      userName: student.name,
      userPhone: student.phone,
      courseId: item.courseId,
      courseTitle: course.title,
      status: expired ? 'expired' : 'active',
      startAt: ts(-120),
      endAt: ts(item.endDays),
      source: item.source,
      paymentRequestId: item.paymentId,
      createdAt: ts(-120),
      updatedAt: ts(-120),
    };
    store.put(`subscriptions/${subscription.id}`, subscription);
  }

  const payment = (
    id: string,
    uid: string,
    courseId: string,
    method: PaymentRequest['method'],
    status: PaymentRequest['status'],
    daysAgo: number,
    rejectionReason: string | null = null,
  ): PaymentRequest | null => {
    const student = STUDENTS.find((s) => s.uid === uid);
    const course = COURSES.find((c) => c.id === courseId);
    if (!student || !course) return null;
    const request: PaymentRequest = {
      id,
      uid,
      userName: student.name,
      userPhone: student.phone,
      userGrade: student.grade,
      courseId,
      courseTitle: course.title,
      amount: course.price,
      method,
      senderNumber: student.phone,
      transactionRef: `TX${String(100000 + Math.abs(daysAgo) * 731 + id.length * 97)}`,
      receiptUrl: 'https://example.com/demo/receipt-sample.webp',
      status,
      rejectionReason,
      createdAt: ts(-daysAgo),
      reviewedAt: status === 'pending' ? null : ts(-daysAgo + 1),
      reviewedBy: status === 'pending' ? null : DEMO_ADMIN.uid,
    };
    store.put(`paymentRequests/${id}`, request);
    return request;
  };

  payment('pay-1', 'stu-mariam', 'course-foundation', 'vodafone_cash', 'pending', 1);
  payment('pay-2', 'stu-nour', 'course-foundation', 'instapay', 'pending', 2);
  payment('pay-7', 'stu-habiba', 'course-1st', 'vodafone_cash', 'pending', 0);
  payment('pay-3', 'stu-ahmed', 'course-3rd', 'vodafone_cash', 'approved', 119);
  payment('pay-4', 'stu-mariam', 'course-2nd', 'instapay', 'approved', 10);
  payment('pay-5', 'stu-omar', 'course-1st', 'vodafone_cash', 'approved', 115);
  payment('pay-8', 'stu-nour', 'course-3rd', 'instapay', 'approved', 25);
  payment('pay-6', 'stu-kareem', 'course-2nd', 'vodafone_cash', 'rejected', 9, 'صورة الإيصال غير واضحة — برجاء إعادة رفع صورة واضحة للإيصال.');

  /* مجموعات السنتر والحضور */
  const groups: Group[] = [
    { id: 'grp-sat', name: 'مجموعة السبت 4 العصر', grade: 'third', schedule: 'السبت 4:00 عصراً — قاعة 1', description: 'مجموعة الصف الثالث الثانوي', active: true, createdAt: ts(-100), updatedAt: ts(-10) },
    { id: 'grp-tue', name: 'مجموعة الثلاثاء 6 مساءً', grade: 'second', schedule: 'الثلاثاء 6:00 مساءً — قاعة 2', description: 'مجموعة الصف الثاني الثانوي', active: true, createdAt: ts(-100), updatedAt: ts(-10) },
    { id: 'grp-thu', name: 'مجموعة الخميس 5 مساءً', grade: 'first', schedule: 'الخميس 5:00 مساءً — قاعة 3', description: 'مجموعة الصف الأول الثانوي', active: true, createdAt: ts(-100), updatedAt: ts(-10) },
  ];
  for (const group of groups) store.put(`groups/${group.id}`, group);

  const members: Record<string, string[]> = {
    'grp-sat': ['stu-ahmed', 'stu-nour', 'stu-youssef', 'stu-salma', 'stu-ziad', 'stu-hassan', 'stu-ibrahim', 'stu-mahmoud'],
    'grp-tue': ['stu-mariam', 'stu-kareem', 'stu-farida', 'stu-aya'],
    'grp-thu': ['stu-omar', 'stu-habiba', 'stu-mai'],
  };
  for (const [groupId, uids] of Object.entries(members)) {
    for (const uid of uids) {
      const student = STUDENTS.find((s) => s.uid === uid);
      if (!student) continue;
      const member: GroupMember = { id: `${groupId}_${uid}`, groupId, uid, userName: student.name, userPhone: student.phone, joinedAt: ts(-90) };
      store.put(`groupMembers/${member.id}`, member);
    }
  }

  const sessions: Array<{ id: string; groupId: string; title: string; daysAgo: number; open: boolean; code: string }> = [
    { id: 'ses-sat-1', groupId: 'grp-sat', title: 'الحصة الأولى: التيار الكهربائي', daysAgo: 7, open: false, code: '482913' },
    { id: 'ses-sat-2', groupId: 'grp-sat', title: 'الحصة الثانية: قانون أوم', daysAgo: 2, open: false, code: '739104' },
    { id: 'ses-sat-3', groupId: 'grp-sat', title: 'الحصة الثالثة: قانونا كيرشوف', daysAgo: 0, open: true, code: '516208' },
    { id: 'ses-tue-1', groupId: 'grp-tue', title: 'الحصة الأولى: الحركة الاهتزازية', daysAgo: 5, open: false, code: '904617' },
    { id: 'ses-tue-2', groupId: 'grp-tue', title: 'الحصة الثانية: الحركة الموجية', daysAgo: 0, open: true, code: '268351' },
    { id: 'ses-thu-1', groupId: 'grp-thu', title: 'الحصة الأولى: القياس الفيزيائي', daysAgo: 3, open: false, code: '617490' },
    { id: 'ses-thu-2', groupId: 'grp-thu', title: 'الحصة الثانية: صيغة الأبعاد', daysAgo: 0, open: true, code: '350926' },
  ];
  for (const session of sessions) {
    const group = groups.find((g) => g.id === session.groupId);
    if (!group) continue;
    const doc: AttendanceSession = {
      id: session.id,
      groupId: session.groupId,
      groupName: group.name,
      title: session.title,
      sessionDate: ts(-session.daysAgo),
      isOpen: session.open,
      createdAt: ts(-session.daysAgo),
      closedAt: session.open ? null : ts(-session.daysAgo, 2),
    };
    store.put(`attendanceSessions/${session.id}`, doc);
    store.put(`attendanceSecrets/${session.id}`, { id: session.id, code: session.code });
  }

  const records: Array<{ sessionId: string; uids: string[] }> = [
    { sessionId: 'ses-sat-1', uids: ['stu-ahmed', 'stu-nour', 'stu-youssef', 'stu-salma', 'stu-ziad', 'stu-hassan'] },
    { sessionId: 'ses-sat-2', uids: ['stu-ahmed', 'stu-nour', 'stu-youssef', 'stu-salma', 'stu-ibrahim', 'stu-mahmoud'] },
    { sessionId: 'ses-sat-3', uids: ['stu-ahmed', 'stu-nour'] },
    { sessionId: 'ses-tue-1', uids: ['stu-mariam', 'stu-farida', 'stu-aya'] },
    { sessionId: 'ses-tue-2', uids: ['stu-mariam', 'stu-farida'] },
    { sessionId: 'ses-thu-1', uids: ['stu-omar', 'stu-habiba'] },
    { sessionId: 'ses-thu-2', uids: ['stu-omar'] },
  ];
  for (const entry of records) {
    const session = sessions.find((s) => s.id === entry.sessionId);
    const group = session ? groups.find((g) => g.id === session.groupId) : undefined;
    if (!session || !group) continue;
    for (const uid of entry.uids) {
      const student = STUDENTS.find((s) => s.uid === uid);
      if (!student) continue;
      const record: AttendanceRecord = {
        id: `${session.id}_${uid}`,
        sessionId: session.id,
        groupId: group.id,
        groupName: group.name,
        sessionTitle: session.title,
        uid,
        userName: student.name,
        code: session.code,
        createdAt: ts(-session.daysAgo, 1),
        points: ATTENDANCE_POINTS,
      };
      store.put(`attendanceRecords/${record.id}`, record);
      attendanceCount.set(uid, (attendanceCount.get(uid) ?? 0) + 1);
    }
  }

  /* تجميع النقاط على المستخدمين */
  for (const student of STUDENTS) {
    const examTotal = examPoints.get(student.uid) ?? 0;
    const attendanceTotal = (attendanceCount.get(student.uid) ?? 0) * ATTENDANCE_POINTS;
    const current = read<AppUser>(store, `users/${student.uid}`);
    store.put(`users/${student.uid}`, {
      ...current,
      examPoints: examTotal,
      attendancePoints: attendanceTotal,
      points: examTotal + attendanceTotal,
    });
  }

  /* إشعارات تجريبية للطالب */
  store.put('notifications/stu-ahmed/items/n-1', {
    id: 'n-1',
    type: 'exam',
    title: 'تم تصحيح امتحانك',
    body: 'حصلت على 60% في امتحان التيار الكهربائي وقانون أوم.',
    link: '/exam/exam-3-1/result/stu-ahmed_exam-3-1_1',
    read: false,
    createdAt: ts(-5),
  });
  store.put('notifications/stu-ahmed/items/n-2', {
    id: 'n-2',
    type: 'attendance',
    title: 'تم تسجيل حضورك',
    body: 'حصلت على 5 نقاط لحضور الحصة الثالثة: قانونا كيرشوف.',
    link: '/dashboard/attendance',
    read: false,
    createdAt: ts(0, -2),
  });
  store.put('notifications/stu-ahmed/items/n-3', {
    id: 'n-3',
    type: 'payment',
    title: 'تم قبول طلب الدفع',
    body: 'تم تفعيل كورس فيزياء الصف الثالث الثانوي — الترم الأول.',
    link: '/courses/course-3rd',
    read: true,
    createdAt: ts(-118),
  });
}
