/* ================================================================
   CẤU HÌNH FIREBASE — chỉ cần sửa tệp này
   1) Firebase Console → dự án kiemtratructuyen → ⚙ Project settings
      → General → Your apps → Web app (</>) → "SDK setup and
      configuration" → chọn "Config", sao chép các giá trị vào dưới.
   2) ADMIN_EMAILS: email đăng nhập của giáo viên (có thể nhiều email).
      Phải GIỐNG HỆT danh sách trong tệp firestore.rules.
   ================================================================ */
window.FIREBASE_CONFIG = {
  apiKey: "AIzaSyB-OBRkjX6VhE8Fyszg7SOY2YuOMTz41tA",
  authDomain: "kiemtratructuyen.firebaseapp.com",
  projectId: "kiemtratructuyen",
  storageBucket: "kiemtratructuyen.firebasestorage.app",
  messagingSenderId: "621659985312",
  appId: "1:621659985312:web:32e1c3b98bc5016f7480c5"
};
window.ADMIN_EMAILS = ["tuyenanhphan@gmail.com"];
