import { signInWithPopup, onAuthStateChanged } from 'firebase/auth';
import { auth, googleProvider, db } from './lib/firebase.js';
import { fetchUserDoc, createUserDoc } from './lib/user-profile-io.js';
import { buildNewUserDoc, getPostLoginRedirect } from './lib/user-profile.js';
import { showPageError } from './lib/page-error.js';
import { mascotSrc } from './lib/mascot.js';
import { attachUiSounds, triggerMascotReaction } from './lib/ui-sound.js';
import { readReadySession } from './lib/local-cache.js';

// เคยล็อกอินและ onboarding แล้ว → ไปหน้าหลักทันที ไม่ต้องรอ Firebase
// ถ้า session หมดจริง หน้าหลักจะล้าง cache แล้วส่งกลับมาที่นี่ (ไม่วน เพราะ cache ถูกล้างแล้ว)
if (readReadySession()) {
  window.location.replace('./dashboard.html');
}

const base = import.meta.env.BASE_URL;
const mascotEl = document.getElementById('mascot');
if (mascotEl) {
  mascotEl.onerror = () => {
    mascotEl.src = mascotSrc('normal', base, 'png');
  };
  mascotEl.src = mascotSrc('normal', base, 'webp');
}
attachUiSounds();

// ทักทายน้องหยกบนหน้า Login
const LOGIN_GREETINGS = [
  'มาฝึกอังกฤษกันเถอะ! 🌱',
  'เก่งขึ้นได้ทุกวัน สู้ๆ นะ! ✨',
  'วันนี้ลองเปิดร้านคาเฟ่ไหม? ☕',
  'น้องหยกรอเล่นด้วยอยู่นะ! 🐰',
];
let loginGreetingIdx = 0;
const mascotBtn = document.getElementById('login-mascot-btn');
const mascotSpeech = document.getElementById('login-mascot-speech');
if (mascotBtn && mascotSpeech) {
  mascotBtn.addEventListener('click', () => {
    loginGreetingIdx = (loginGreetingIdx + 1) % LOGIN_GREETINGS.length;
    mascotSpeech.textContent = LOGIN_GREETINGS[loginGreetingIdx];
    triggerMascotReaction(mascotEl);
  });
}

// 1. ตรวจจับ LINE In-App Browser และระบบปฏิบัติการ
function checkLineBrowser() {
  const ua = navigator.userAgent || navigator.vendor || window.opera || '';
  const isLine = /\bLine\//i.test(ua);
  const isAndroid = /Android/i.test(ua);

  const guideBox = document.getElementById('line-browser-guide');
  const iosSteps = document.getElementById('line-steps-ios');
  const androidSteps = document.getElementById('line-steps-android');
  const copyBtn = document.getElementById('copy-link-btn');
  const copyFeedback = document.getElementById('copy-feedback');

  if (isLine && guideBox) {
    guideBox.hidden = false;
    if (isAndroid) {
      if (iosSteps) iosSteps.hidden = true;
      if (androidSteps) androidSteps.hidden = false;
    } else {
      if (iosSteps) iosSteps.hidden = false;
      if (androidSteps) androidSteps.hidden = true;
    }
  }

  if (copyBtn) {
    copyBtn.addEventListener('click', async () => {
      const cleanUrl = window.location.origin + window.location.pathname;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(cleanUrl);
        } else {
          const tempInput = document.createElement('input');
          tempInput.value = cleanUrl;
          document.body.appendChild(tempInput);
          tempInput.select();
          document.execCommand('copy');
          document.body.removeChild(tempInput);
        }
        if (copyFeedback) {
          copyFeedback.textContent =
            '✨ คัดลอกลิงก์สำเร็จแล้ว! สลับไปเปิดใน Safari หรือ Chrome แล้ววางลิงก์ได้เลยครับ';
          copyFeedback.hidden = false;
          setTimeout(() => {
            copyFeedback.hidden = true;
          }, 6000);
        }
      } catch {
        if (copyFeedback) {
          copyFeedback.textContent = `📋 กรุณาคัดลอกลิงก์นี้ไปเปิดใน Safari หรือ Chrome: ${cleanUrl}`;
          copyFeedback.hidden = false;
        }
      }
    });
  }

  return isLine;
}

const isInsideLine = checkLineBrowser();

function highlightLineGuide() {
  const guideBox = document.getElementById('line-browser-guide');
  const inlineAlert = document.getElementById('line-inline-alert');
  if (!guideBox) return;

  guideBox.hidden = false;
  if (inlineAlert) inlineAlert.hidden = false;
  guideBox.classList.remove('is-highlighted');
  void guideBox.offsetWidth;
  guideBox.classList.add('is-highlighted');

  const prefersReduced =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  guideBox.scrollIntoView({ behavior: prefersReduced ? 'auto' : 'smooth', block: 'center' });

  const copyBtn = document.getElementById('copy-link-btn');
  if (copyBtn) {
    copyBtn.focus({ preventScroll: true });
  } else {
    guideBox.focus({ preventScroll: true });
  }
}

// 2. ตรวจจับ Session เดิมที่เคยล็อกอินไว้แล้ว — ถือว่ามีสิทธิ์ ให้พากลับเข้าหน้าหลักทันที
onAuthStateChanged(auth, async (firebaseUser) => {
  if (!firebaseUser) return;
  try {
    const userDoc = await fetchUserDoc(db, firebaseUser.uid);
    const target = getPostLoginRedirect(userDoc) === 'onboarding' ? './onboarding.html' : './dashboard.html';
    window.location.replace(target);
  } catch (err) {
    console.error('Auto-login session restore error:', err);
  }
});

// 3. จัดการการคลิกปุ่มเข้าสู่ระบบด้วย Google
const googleSignInBtn = document.getElementById('google-signin-btn');
if (googleSignInBtn) {
  googleSignInBtn.addEventListener('click', async () => {
    // หากตรวจพบว่าเปิดอยู่ใน LINE ให้เน้นกล่องแนะนำ inline แทน alert() เพื่อไม่ให้ติด 403 disallowed_useragent
    if (isInsideLine) {
      highlightLineGuide();
      return;
    }

    googleSignInBtn.disabled = true;
    try {
      const result = await signInWithPopup(auth, googleProvider);
      let userDoc = await fetchUserDoc(db, result.user.uid);
      if (!userDoc) {
        userDoc = buildNewUserDoc(result.user);
        await createUserDoc(db, result.user.uid, userDoc);
      }
      const target = getPostLoginRedirect(userDoc) === 'onboarding' ? './onboarding.html' : './dashboard.html';
      window.location.href = target;
    } catch (error) {
      if (error.code === 'auth/popup-closed-by-user') return;
      if (error.code === 'auth/popup-blocked') {
        showPageError('เบราว์เซอร์บล็อกป๊อปอัป กรุณาอนุญาตป๊อปอัปแล้วลองใหม่อีกครั้ง');
        return;
      }
      showPageError('เข้าสู่ระบบไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
      console.error(error);
    } finally {
      googleSignInBtn.disabled = false;
    }
  });
}
