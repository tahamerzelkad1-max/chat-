import { createClient } from '@supabase/supabase-js'

export const sb = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY)

export type Profile = { id: string; username: string; avatar_url: string | null; about: string | null; last_seen: string }
export type Msg = {
  id: string; conversation_id: string; sender_id: string
  kind: 'text' | 'image' | 'video' | 'file' | 'sticker'
  body: string | null; media_url: string | null; reply_to: string | null; mentions: string[]; created_at: string
}
export type Chat = {
  id: string; is_group: boolean; name: string | null; last_read: string
  members: { user_id: string; last_read: string; profiles: Profile }[]
}

export const STICKERS: Record<string, string[]> = {
  '😀': ['😀', '😂', '🥰', '😎', '🤩', '😭', '😡', '🥳', '🤔', '😴', '🤯', '🙄'],
  '🐱': ['🐱', '🐶', '🦊', '🐼', '🦁', '🐸', '🐵', '🦄', '🐧', '🐢', '🐙', '🦋'],
  '✨': ['❤️', '🔥', '👍', '🎉', '💯', '🙏', '👏', '💪', '🌹', '☕', '🎁', '⭐'],
}
export const ANIM = new Set(['🔥', '🎉', '❤️', '⭐', '🦄', '😂', '🥳']) // ملصقات متحركة

const en = {
  email: 'Email', password: 'Password (6+ characters)', username: 'Username', signin: 'Sign in', signup: 'Create account',
  noacct: 'No account? Create one', hasacct: 'Have an account? Sign in', confirm: 'Check your email to confirm the account, then sign in.',
  search: 'Search chats and messages', newchat: 'New chat', groupname: 'Group name (to make a group)', create: 'Start chat', type: 'Type a message',
  reply: 'Reply', online: 'online', lastseen: 'last seen', typing: 'is typing…', settings: 'Settings', save: 'Save', lang: 'Language',
  dark: 'Dark mode', notif: 'Notifications', logout: 'Log out', about: 'About', photo: 'Change photo', empty: 'Select a chat to start messaging',
  you: 'You', add: 'Add sticker', nores: 'No results', del: 'Delete', findusers: 'Find people by username',
}
const ar: typeof en = {
  email: 'البريد الإلكتروني', password: 'كلمة المرور (6 أحرف فأكثر)', username: 'اسم المستخدم', signin: 'تسجيل الدخول', signup: 'إنشاء حساب',
  noacct: 'ليس لديك حساب؟ أنشئ حساباً', hasacct: 'لديك حساب؟ سجّل الدخول', confirm: 'تحقق من بريدك لتأكيد الحساب ثم سجّل الدخول.',
  search: 'ابحث في المحادثات والرسائل', newchat: 'محادثة جديدة', groupname: 'اسم المجموعة (لإنشاء مجموعة)', create: 'ابدأ المحادثة', type: 'اكتب رسالة',
  reply: 'رد', online: 'متصل الآن', lastseen: 'آخر ظهور', typing: 'يكتب الآن…', settings: 'الإعدادات', save: 'حفظ', lang: 'اللغة',
  dark: 'الوضع الليلي', notif: 'الإشعارات', logout: 'تسجيل الخروج', about: 'نبذة', photo: 'تغيير الصورة', empty: 'اختر محادثة لبدء المراسلة',
  you: 'أنت', add: 'إضافة ملصق', nores: 'لا نتائج', del: 'حذف', findusers: 'ابحث عن مستخدمين بالاسم',
}
export const dict = { en, ar }
