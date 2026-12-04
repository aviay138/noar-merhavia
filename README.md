# נוער מרחביה · אפליקציית נוכחות

אפליקציית רשת (PWA) שאפשר להתקין על מסך הבית. מדריכים מדווחים נוכחות, ונעמה מקבלת את הדיווחים, נתונים ודוחות PDF לווצאפ.

- מסך מדריכים: `https://<user>.github.io/noar-merhavia/`
- מסך רכזת (נעמה): `https://<user>.github.io/noar-merhavia/#admin`

## הקמה (פעם אחת)

### 1. Firebase (מסד הנתונים)
1. נכנסים ל-https://console.firebase.google.com ← **Create a project** ← שם: `noar-merhavia` (את Google Analytics אפשר לכבות).
2. **Build → Firestore Database → Create database** ← מיקום `eur3 (europe-west)` ← **Production mode**.
3. בלשונית **Rules** מדביקים את התוכן של `firestore.rules`, מחליפים את שתי כתובות המייל במיילים של נעמה ושלך, ולוחצים **Publish**.
4. **Build → Authentication → Sign-in method → Google → Enable**. נעמה ואביחי נכנסים עם חשבון ה-Gmail שלהם, בלי סיסמה נפרדת.
5. רק המיילים שמופיעים בכללי האבטחה מקבלים גישה לממשק הרכזת.
6. **Authentication → Settings → Authorized domains → Add domain**: `<user>.github.io`
7. ⚙️ **Project settings → General → Your apps → `</>` (Web)** ← שם `noar` ← מעתיקים את `firebaseConfig` ומדביקים אותו בקובץ `config.js`.

### 2. GitHub Pages (האתר)
1. יוצרים מאגר ציבורי חדש בשם `noar-merhavia` ומעלים אליו את כל הקבצים.
2. **Settings → Pages → Deploy from a branch → main / root → Save**.

### 3. הפעלה
1. נעמה נכנסת ל-`…/#admin` ולוחצת "כניסה עם Google".
2. בפעם הראשונה המערכת מבקשת את **קוד המדריכים**. הקוד טוען את רשימות החניכים.
3. בלשונית **רשימות** יש קישור מוכן למדריכים. שולחים אותו בקבוצת הווצאפ.

## פרטיות
- רשימת השמות שמורה במאגר כקובץ מוצפן (`roster.enc.js`), וקוד המדריכים פותח אותה.
- מדריכים יכולים רק לשלוח דיווחים. רק נעמה (ומי שמופיע בכללי האבטחה) קוראת אותם.
