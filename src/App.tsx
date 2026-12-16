import { lazyRoute } from '@/lib/lazyRoute';
import { Route, Routes } from 'react-router-dom';
import { AdminLayout, PublicLayout, ScrollToTop, StudentLayout } from '@/components/layout/Layouts';
import { AdminRoute, GuestRoute, ProtectedRoute } from '@/components/routing/Guards';
import { DemoBanner } from '@/components/common/DemoBanner';

const HomePage = lazyRoute(() => import('@/pages/public/HomePage'));
const CoursesPage = lazyRoute(() => import('@/pages/public/CoursesPage'));
const CourseDetailPage = lazyRoute(() => import('@/pages/public/CourseDetailPage'));
const NotFoundPage = lazyRoute(() => import('@/pages/public/NotFoundPage'));
const PrivacyPage = lazyRoute(() => import('@/pages/public/PrivacyPage'));
const TermsPage = lazyRoute(() => import('@/pages/public/TermsPage'));
const LoginPage = lazyRoute(() => import('@/pages/auth/LoginPage'));
const RegisterPage = lazyRoute(() => import('@/pages/auth/RegisterPage'));
const AdminSetupPage = lazyRoute(() => import('@/pages/auth/AdminSetupPage'));

const DashboardPage = lazyRoute(() => import('@/pages/student/DashboardPage'));
const ProfilePage = lazyRoute(() => import('@/pages/student/ProfilePage'));
const StudentPaymentsPage = lazyRoute(() => import('@/pages/student/StudentPaymentsPage'));
const AttendancePage = lazyRoute(() => import('@/pages/student/AttendancePage'));
const LeaderboardPage = lazyRoute(() => import('@/pages/student/LeaderboardPage'));
const LecturePlayerPage = lazyRoute(() => import('@/pages/student/LecturePlayerPage'));
const ExamPage = lazyRoute(() => import('@/pages/student/ExamPage'));
const ExamResultPage = lazyRoute(() => import('@/pages/student/ExamResultPage'));
const CheckoutPage = lazyRoute(() => import('@/pages/student/CheckoutPage'));

const AdminOverviewPage = lazyRoute(() => import('@/pages/admin/AdminOverviewPage'));
const AdminCoursesPage = lazyRoute(() => import('@/pages/admin/AdminCoursesPage'));
const AdminCourseContentPage = lazyRoute(() => import('@/pages/admin/AdminCourseContentPage'));
const AdminExamsPage = lazyRoute(() => import('@/pages/admin/AdminExamsPage'));
const AdminExamQuestionsPage = lazyRoute(() => import('@/pages/admin/AdminExamQuestionsPage'));
const AdminPaymentsPage = lazyRoute(() => import('@/pages/admin/AdminPaymentsPage'));
const AdminStudentsPage = lazyRoute(() => import('@/pages/admin/AdminStudentsPage'));
const AdminCodesPage = lazyRoute(() => import('@/pages/admin/AdminCodesPage'));
// صفحة الطباعة خارج AdminLayout حتى لا يظهر أي شريط تنقّل في الورقة
const CodesPrintPage = lazyRoute(() => import('@/pages/admin/CodesPrintPage'));
const AdminGroupsPage = lazyRoute(() => import('@/pages/admin/AdminGroupsPage'));
const AdminSettingsPage = lazyRoute(() => import('@/pages/admin/AdminSettingsPage'));

export default function App() {
  return (
    <>
      <ScrollToTop />
      <Routes>
        {/* الصفحات العامة */}
        <Route element={<PublicLayout />}>
          <Route index element={<HomePage />} />
          <Route path="courses" element={<CoursesPage />} />
          <Route path="courses/:courseId" element={<CourseDetailPage />} />
          <Route path="privacy" element={<PrivacyPage />} />
          <Route path="terms" element={<TermsPage />} />
          <Route
            path="login"
            element={
              <GuestRoute>
                <LoginPage />
              </GuestRoute>
            }
          />
          <Route
            path="register"
            element={
              <GuestRoute>
                <RegisterPage />
              </GuestRoute>
            }
          />
          {/* إعداد حساب المشرف الأول — متاح دائماً، ويُغلق تلقائياً بعد أول استخدام */}
          <Route path="setup" element={<AdminSetupPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>

        {/* صفحات الطالب */}
        <Route
          element={
            <ProtectedRoute>
              <StudentLayout />
            </ProtectedRoute>
          }
        >
          <Route path="dashboard" element={<DashboardPage />} />
          <Route path="dashboard/profile" element={<ProfilePage />} />
          <Route path="dashboard/payments" element={<StudentPaymentsPage />} />
          <Route path="dashboard/attendance" element={<AttendancePage />} />
          <Route path="dashboard/leaderboard" element={<LeaderboardPage />} />
          <Route path="checkout/:courseId" element={<CheckoutPage />} />
          <Route path="courses/:courseId/lectures/:lectureId" element={<LecturePlayerPage />} />
          <Route path="exams/:examId" element={<ExamPage />} />
          <Route path="exams/:examId/result/:attemptId" element={<ExamResultPage />} />
        </Route>

        {/* لوحة التحكم */}
        <Route
          element={
            <AdminRoute>
              <AdminLayout />
            </AdminRoute>
          }
        >
          <Route path="admin" element={<AdminOverviewPage />} />
          <Route path="admin/courses" element={<AdminCoursesPage />} />
          <Route path="admin/courses/:courseId" element={<AdminCourseContentPage />} />
          <Route path="admin/exams" element={<AdminExamsPage />} />
          <Route path="admin/exams/:examId" element={<AdminExamQuestionsPage />} />
          <Route path="admin/payments" element={<AdminPaymentsPage />} />
          <Route path="admin/students" element={<AdminStudentsPage />} />
          <Route path="admin/groups" element={<AdminGroupsPage />} />
          <Route path="admin/settings" element={<AdminSettingsPage />} />
          <Route path="admin/codes" element={<AdminCodesPage />} />
        </Route>

        <Route
          path="admin/codes/print"
          element={
            <AdminRoute>
              <CodesPrintPage />
            </AdminRoute>
          }
        />
      </Routes>
      <DemoBanner />
    </>
  );
}
