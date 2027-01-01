import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  ShieldCheck,
  Clock,
  BookOpen,
  CheckCircle2,
  XCircle,
  Flag,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Plus,
  Trash2,
  Download,
  Search,
  Award,
  Users,
  FileText,
  BarChart3,
  Eye,
  EyeOff,
  AlertTriangle,
  Sparkles,
  Check,
  Menu,
  X,
  ArrowRight,
  Lock,
  User,
  UserX,
  UserCheck,
  Edit3,
  RefreshCw,
  Grid,
  Play,
  Sun,
  Moon,
  Upload,
  ListPlus,
  Database,
  Shuffle,
  KeyRound,
  Archive,
  Save,
  Loader2,
} from 'lucide-react';
import { apiPost } from './api.js';

function formatTime(msOrSec, isMs = false) {
  const sec = isMs ? Math.ceil(Math.max(0, msOrSec) / 1000) : Math.max(0, Math.floor(msOrSec));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function getLetter(index) {
  return String.fromCharCode(65 + index);
}

function parseBulkQuestionsText(rawText) {
  if (!rawText || !rawText.trim()) return [];
  const blocks = rawText
    .replace(/\r\n/g, '\n')
    .trim()
    .split(/\n\s*\n+/)
    .map((b) => b.trim())
    .filter(Boolean);

  const parsed = [];
  blocks.forEach((block) => {
    const lines = block
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) return;
    const text = lines[0];
    const options = [];
    const answer = [];
    lines.slice(1).forEach((line, oi) => {
      if (line.startsWith('*')) {
        answer.push(oi);
        options.push(line.slice(1).trim());
      } else {
        options.push(line);
      }
    });
    if (options.length >= 2) {
      parsed.push({
        text,
        options,
        answer: answer.length > 0 ? answer : [0],
      });
    }
  });
  return parsed;
}

export default function App() {
  // Light / Dark Mode
  const [darkMode, setDarkMode] = useState(() => {
    try {
      return localStorage.getItem('exam_hall_theme') === 'dark';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('exam_hall_theme', darkMode ? 'dark' : 'light');
    } catch {}
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  // Loading states
  const [booting, setBooting] = useState(true);
  const [busyMessage, setBusyMessage] = useState('');

  // Navigation & Auth Tokens (stored in localStorage for convenience)
  const [view, setView] = useState('dashboard'); // dashboard | student-auth | profile | runner | result | admin-login | admin
  const [studentToken, setStudentToken] = useState(() => {
    try { return localStorage.getItem('eh_user_token') || ''; } catch { return ''; }
  });
  const [adminSession, setAdminSession] = useState(() => {
    try { return localStorage.getItem('eh_admin_session') || ''; } catch { return ''; }
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Public data
  const [liveExams, setLiveExams] = useState([]);
  const [profile, setProfile] = useState(null); // { name, roll, history }
  const [examCodeModal, setExamCodeModal] = useState(null); // { exam, code }

  // Auth forms
  const [authTab, setAuthTab] = useState('signin'); // signin | register | reset
  const [signinForm, setSigninForm] = useState({ roll: '', password: '' });
  const [registerForm, setRegisterForm] = useState({ name: '', password: '' });
  const [resetForm, setResetForm] = useState({ roll: '', code: '', password: '' });
  const [authError, setAuthError] = useState('');
  const [newAccountInfo, setNewAccountInfo] = useState(null); // { roll, code }

  // Password change in profile modal
  const [pwForm, setPwForm] = useState({ old: '', password: '' });
  const [pwOpen, setPwOpen] = useState(false);

  // Exam Runner state (all questions scrollable on one page)
  const [attempt, setAttempt] = useState(null); // { token, name, title, left, answers, paper }
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [activeQIdx, setActiveQIdx] = useState(0);
  const [flagged, setFlagged] = useState({});
  const [saveLabel, setSaveLabel] = useState('Saved');
  const [paletteOpen, setPaletteOpen] = useState(true);
  const [submitModalOpen, setSubmitModalOpen] = useState(false);
  const [resultData, setResultData] = useState(null);
  const qRefs = useRef({});
  const saveTimerRef = useRef(null);

  // Admin state
  const [adminPass, setAdminPass] = useState('');
  const [showAdminPass, setShowAdminPass] = useState(false);
  const [adminError, setAdminError] = useState('');
  const [adminTab, setAdminTab] = useState('settings'); // settings | banks | results | students
  const [adminData, setAdminData] = useState(null);
  const [settingsDraft, setSettingsDraft] = useState(null);
  const [selectedBankIds, setSelectedBankIds] = useState([]);
  const [newExamTitle, setNewExamTitle] = useState('');
  const [newBankName, setNewBankName] = useState('');
  const [renameBankName, setRenameBankName] = useState('');
  const [qModalOpen, setQModalOpen] = useState(false);
  const [qModalMode, setQModalMode] = useState('bulk');
  const [singleQ, setSingleQ] = useState({ text: '', options: ['', '', '', ''], answer: [0] });
  const [selectedQIds, setSelectedQIds] = useState([]);
  const [editingQId, setEditingQId] = useState(null);
  const [bulkText, setBulkText] = useState('');
  const [resultSearch, setResultSearch] = useState('');
  const [studentSearch, setStudentSearch] = useState('');
  const [studentPwModal, setStudentPwModal] = useState(null); // { roll, name, password }

  // Toast
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);
  const showToast = useCallback((message, tone = 'info') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message, tone });
    toastTimerRef.current = setTimeout(() => setToast(null), 3200);
  }, []);

  // Theme tokens
  const t = {
    page: darkMode ? 'bg-slate-950 text-slate-100' : 'bg-slate-50 text-slate-900',
    header: darkMode ? 'bg-slate-900/95 border-slate-800' : 'bg-white/90 border-slate-200/80',
    card: darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200/80 shadow-sm',
    soft: darkMode ? 'bg-slate-800/70 border-slate-700' : 'bg-slate-50 border-slate-200/70',
    textMain: darkMode ? 'text-slate-100' : 'text-slate-900',
    textSub: darkMode ? 'text-slate-400' : 'text-slate-500',
    textBody: darkMode ? 'text-slate-300' : 'text-slate-600',
    input: darkMode
      ? 'bg-slate-800 border-slate-700 text-slate-100 placeholder:text-slate-500 focus:border-indigo-400'
      : 'bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-indigo-500',
    navIdle: darkMode ? 'text-slate-300 hover:bg-slate-800' : 'text-slate-600 hover:bg-slate-100',
    navActive: darkMode ? 'bg-indigo-500/20 text-indigo-300' : 'bg-indigo-50 text-indigo-700',
    border: darkMode ? 'border-slate-800' : 'border-slate-200',
    divider: darkMode ? 'divide-slate-800' : 'divide-slate-100',
    thead: darkMode ? 'bg-slate-800/80 text-slate-300' : 'bg-slate-50 text-slate-500',
    rowHover: darkMode ? 'hover:bg-slate-800/50' : 'hover:bg-slate-50/70',
    ghost: darkMode ? 'border-slate-700 text-slate-200 hover:bg-slate-800' : 'border-slate-200 text-slate-700 hover:bg-slate-50',
  };

  const parsedBulk = useMemo(() => parseBulkQuestionsText(bulkText), [bulkText]);

  const loadLiveExams = useCallback(async () => {
    const list = await apiPost('info', {});
    setLiveExams(Array.isArray(list) ? list : []);
  }, []);

  const loadProfile = useCallback(async (tok) => {
    const tokenToUse = tok ?? studentToken;
    if (!tokenToUse) return null;
    try {
      const p = await apiPost('profile', { user: tokenToUse });
      setProfile(p);
      return p;
    } catch (e) {
      if (e.status === 401) {
        setStudentToken('');
        setProfile(null);
        try { localStorage.removeItem('eh_user_token'); } catch {}
      }
      return null;
    }
  }, [studentToken]);

  const syncAdminState = useCallback((data) => {
    setAdminData(data);
    setSettingsDraft({ ...data.settings });
    setSelectedBankIds([...(data.selected || [])]);
    const currentBank = (data.banks || []).find((b) => b.id === data.bank);
    setRenameBankName(currentBank ? currentBank.name : '');
  }, []);

  const adminCall = useCallback(async (payload = {}, msg = '') => {
    if (msg) setBusyMessage(msg);
    try {
      const data = await apiPost('admin', { session: adminSession, ...payload });
      syncAdminState(data);
      return data;
    } catch (e) {
      if (e.status === 401) {
        setAdminSession('');
        try { localStorage.removeItem('eh_admin_session'); } catch {}
        setView('admin-login');
      }
      showToast(e.message, 'warning');
      throw e;
    } finally {
      if (msg) setBusyMessage('');
    }
  }, [adminSession, syncAdminState, showToast]);

  // Initial app boot with loading screen
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await loadLiveExams();
        if (studentToken) await loadProfile(studentToken);
      } catch (e) {
        if (active) showToast(e.message || 'Could not reach server.', 'warning');
      } finally {
        if (active) setTimeout(() => setBooting(false), 350);
      }
    })();
    return () => { active = false; };
  }, []);

  // Exam runner countdown timer
  useEffect(() => {
    if (view !== 'runner' || !attempt) return;
    if (secondsLeft <= 0) {
      handleSubmitAttempt(true);
      return;
    }
    const id = setInterval(() => setSecondsLeft((p) => p - 1), 1000);
    return () => clearInterval(id);
  }, [view, attempt, secondsLeft]);

  // Student auth handlers
  const handleSignin = async (e) => {
    e.preventDefault();
    setAuthError('');
    setBusyMessage('Signing you in...');
    try {
      const res = await apiPost('signin', signinForm);
      setStudentToken(res.user);
      try { localStorage.setItem('eh_user_token', res.user); } catch {}
      await loadProfile(res.user);
      setView('dashboard');
      showToast('Signed in successfully!', 'success');
    } catch (err) {
      setAuthError(err.message);
    } finally {
      setBusyMessage('');
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setAuthError('');
    setBusyMessage('Creating your student account...');
    try {
      const res = await apiPost('register', registerForm);
      setStudentToken(res.user);
      try { localStorage.setItem('eh_user_token', res.user); } catch {}
      setNewAccountInfo({ roll: res.roll, code: res.code });
      await loadProfile(res.user);
      showToast(`Account created! Your roll number is ${res.roll}.`, 'success');
    } catch (err) {
      setAuthError(err.message);
    } finally {
      setBusyMessage('');
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setAuthError('');
    setBusyMessage('Resetting password...');
    try {
      await apiPost('reset', resetForm);
      showToast('Password updated! You can sign in now.', 'success');
      setAuthTab('signin');
      setSigninForm({ roll: resetForm.roll, password: '' });
    } catch (err) {
      setAuthError(err.message);
    } finally {
      setBusyMessage('');
    }
  };

  const handleChangeOwnPassword = async (e) => {
    e.preventDefault();
    setBusyMessage('Updating password...');
    try {
      const res = await apiPost('password', { user: studentToken, ...pwForm });
      setStudentToken(res.user);
      try { localStorage.setItem('eh_user_token', res.user); } catch {}
      setPwForm({ old: '', password: '' });
      setPwOpen(false);
      showToast('Password changed.', 'success');
    } catch (err) {
      showToast(err.message, 'warning');
    } finally {
      setBusyMessage('');
    }
  };

  const handleStudentLogout = () => {
    setStudentToken('');
    setProfile(null);
    try { localStorage.removeItem('eh_user_token'); } catch {}
    setView('dashboard');
    setMobileMenuOpen(false);
    showToast('Signed out.', 'info');
  };

  // Start / Resume Exam
  const beginExamRequest = async (examId, code = '') => {
    if (!studentToken) {
      setView('student-auth');
      showToast('Please sign in or register first.', 'info');
      return;
    }
    setBusyMessage('Preparing your shuffled exam paper...');
    try {
      const res = await apiPost('start', { user: studentToken, exam: examId, code });
      setExamCodeModal(null);
      if (res.done) {
        setResultData(res);
        setView('result');
        return;
      }
      setAttempt(res);
      setSecondsLeft(Math.ceil((res.left || 0) / 1000));
      setActiveQIdx(0);
      setFlagged({});
      setSaveLabel('Saved');
      qRefs.current = {};
      setView('runner');
    } catch (err) {
      showToast(err.message, 'warning');
    } finally {
      setBusyMessage('');
    }
  };

  const handleOpenExam = (exam) => {
    if (!studentToken) {
      setView('student-auth');
      showToast('Sign in with your Roll Number to start the exam.', 'info');
      return;
    }
    if (exam.needCode) {
      setExamCodeModal({ exam, code: '' });
    } else {
      beginExamRequest(exam.id, '');
    }
  };

  const handleSelectOption = (qIndex, optIndex, isMulti) => {
    if (!attempt) return;
    setActiveQIdx(qIndex);
    setAttempt((prev) => {
      const current = [].concat(prev.answers?.[qIndex] ?? []);
      const nextArr = isMulti
        ? current.includes(optIndex)
          ? current.filter((x) => x !== optIndex)
          : [...current, optIndex].sort((a, b) => a - b)
        : [optIndex];
      const nextAnswers = { ...prev.answers, [qIndex]: nextArr };

      // Background auto-save to PostgreSQL
      setSaveLabel('Saving...');
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(async () => {
        try {
          await apiPost('attempt', { token: prev.token, answers: nextAnswers });
          setSaveLabel('Saved');
        } catch {
          setSaveLabel('Retry pending');
        }
      }, 350);

      return { ...prev, answers: nextAnswers };
    });
  };

  const handleClearOption = (qIndex) => {
    setAttempt((prev) => {
      const nextAnswers = { ...prev.answers };
      delete nextAnswers[qIndex];
      return { ...prev, answers: nextAnswers };
    });
  };

  const handleSubmitAttempt = async (auto = false) => {
    if (!attempt) return;
    setSubmitModalOpen(false);
    setBusyMessage(auto ? 'Time up! Grading your exam...' : 'Submitting & grading your exam...');
    try {
      const res = await apiPost('attempt', { token: attempt.token, answers: attempt.answers, submit: true });
      setResultData(res);
      setAttempt(null);
      await loadProfile();
      setView('result');
      showToast(auto ? 'Exam auto-submitted.' : 'Exam submitted!', 'success');
    } catch (err) {
      showToast(err.message, 'warning');
    } finally {
      setBusyMessage('');
    }
  };

  const scrollToQ = (idx) => {
    setActiveQIdx(idx);
    const el = qRefs.current[idx];
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  // Admin handlers
  const openAdminPanel = async () => {
    if (!adminSession) {
      setView('admin-login');
      return;
    }
    setBusyMessage('Loading Admin Console...');
    try {
      const data = await apiPost('admin', { session: adminSession });
      syncAdminState(data);
      setView('admin');
    } catch {
      setView('admin-login');
    } finally {
      setBusyMessage('');
    }
  };

  const handleAdminLogin = async (e) => {
    e.preventDefault();
    setAdminError('');
    setBusyMessage('Verifying admin password...');
    try {
      const res = await apiPost('login', { password: adminPass });
      setAdminSession(res.session);
      try { localStorage.setItem('eh_admin_session', res.session); } catch {}
      const data = await apiPost('admin', { session: res.session });
      syncAdminState(data);
      setAdminPass('');
      setView('admin');
      showToast('Welcome to Admin Console.', 'success');
    } catch (err) {
      setAdminError(err.message);
    } finally {
      setBusyMessage('');
    }
  };

  const handleAdminLogout = () => {
    setAdminSession('');
    setAdminData(null);
    try { localStorage.removeItem('eh_admin_session'); } catch {}
    setView('dashboard');
    showToast('Signed out from Admin.', 'info');
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    if (!settingsDraft || !adminData) return;
    await adminCall(
      { do: 'settings', exam: adminData.exam, settings: settingsDraft, banks: selectedBankIds },
      'Saving exam settings...'
    );
    await loadLiveExams();
    showToast('Exam settings saved!', 'success');
  };

  const handleCreateExam = async (e) => {
    e.preventDefault();
    if (!newExamTitle.trim()) return;
    await adminCall({ do: 'new', title: newExamTitle.trim() }, 'Creating exam...');
    setNewExamTitle('');
    showToast('New exam created.', 'success');
  };

  const handleCreateBank = async (e) => {
    e.preventDefault();
    if (!newBankName.trim()) return;
    await adminCall({ do: 'bank-new', name: newBankName.trim() }, 'Creating question bank...');
    setNewBankName('');
    showToast('Question bank created.', 'success');
  };

  const handleRenameBank = async () => {
    if (!adminData?.bank || !renameBankName.trim()) return;
    await adminCall({ do: 'bank-rename', bank: adminData.bank, name: renameBankName.trim() }, 'Renaming bank...');
    showToast('Bank renamed.', 'success');
  };

  const handleDeleteBank = async () => {
    if (!adminData?.bank) return;
    await adminCall({ do: 'bank-delete', bank: adminData.bank }, 'Deleting bank...');
    showToast('Question bank deleted.', 'info');
  };

  const openNewSingleQ = () => {
    setEditingQId(null);
    setSingleQ({ text: '', options: ['', '', '', ''], answer: [0] });
    setQModalMode('single');
    setQModalOpen(true);
  };

  const startEditQ = (q) => {
    setEditingQId(q.id);
    setSingleQ({
      text: q.text || '',
      options: Array.isArray(q.options) && q.options.length ? [...q.options] : ['', '', '', ''],
      answer: Array.isArray(q.answer) && q.answer.length ? [...q.answer] : [0],
    });
    setQModalMode('single');
    setQModalOpen(true);
  };

  const toggleSelectQ = (id) => {
    setSelectedQIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleBulkDeleteQ = async () => {
    if (!selectedQIds.length) return;
    await adminCall(
      { do: 'delete', exam: adminData.exam, bank: adminData.bank, ids: selectedQIds },
      `Deleting ${selectedQIds.length} question(s)...`
    );
    setSelectedQIds([]);
    showToast('Selected questions deleted.', 'success');
  };

  const handleAddSingleQ = async (e) => {
    e.preventDefault();
    const cleaned = [];
    const ansRemap = [];
    singleQ.options.forEach((raw, oldIdx) => {
      const trimmed = String(raw || '').trim();
      if (trimmed) {
        if (singleQ.answer.includes(oldIdx)) ansRemap.push(cleaned.length);
        cleaned.push(trimmed);
      }
    });
    if (!singleQ.text.trim() || cleaned.length < 2) {
      showToast('Enter question text and at least 2 options.', 'warning');
      return;
    }
    const payloadQ = {
      ...(editingQId ? { id: editingQId } : {}),
      text: singleQ.text.trim(),
      options: cleaned,
      answer: ansRemap.length ? ansRemap : [0],
    };
    await adminCall(
      {
        do: 'add',
        exam: adminData.exam,
        bank: adminData.bank,
        questions: [payloadQ],
      },
      editingQId ? 'Updating question...' : 'Saving question...'
    );
    setSingleQ({ text: '', options: ['', '', '', ''], answer: [0] });
    setEditingQId(null);
    setQModalOpen(false);
    showToast(editingQId ? 'Question updated!' : 'Question added.', 'success');
  };

  const handleBulkAdd = async (e) => {
    e.preventDefault();
    if (!parsedBulk.length) {
      showToast('No valid questions detected.', 'warning');
      return;
    }
    await adminCall(
      { do: 'add', exam: adminData.exam, bank: adminData.bank, questions: parsedBulk },
      `Importing ${parsedBulk.length} questions...`
    );
    setBulkText('');
    setQModalOpen(false);
    showToast(`Imported ${parsedBulk.length} questions!`, 'success');
  };

  const handleBulkFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setBulkText(String(reader.result || ''));
    reader.readAsText(file);
  };

  const handleBackup = async () => {
    setBusyMessage('Exporting database backup...');
    try {
      let offset = 0;
      const allRows = [];
      while (true) {
        const res = await apiPost('admin', { session: adminSession, do: 'backup', offset });
        allRows.push(...(res.rows || []));
        if (res.next === null || res.next === undefined) break;
        offset = res.next;
      }
      const blob = new Blob([JSON.stringify(allRows, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `exam-hall-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast(`Exported ${allRows.length} records.`, 'success');
    } catch (err) {
      showToast(err.message, 'warning');
    } finally {
      setBusyMessage('');
    }
  };

  const handleExportResultsCSV = () => {
    if (!adminData?.results?.length) return;
    const header = 'Roll,Name,Score,Total,Right,Wrong,Passed,RetakeAllowed\n';
    const rows = adminData.results
      .map((r) => `"${r.roll}","${r.name}",${r.score ?? ''},${r.total ?? ''},${r.right ?? ''},${r.wrong ?? ''},${r.passed ? 'Yes' : 'No'},${r.retakeAllowed ? 'Yes' : 'No'}`)
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'exam-hall-results.csv';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Results exported as CSV.', 'success');
  };

  const answeredCount = attempt
    ? (attempt.paper || []).filter((_, i) => [].concat(attempt.answers?.[i] ?? []).length > 0).length
    : 0;
  const flaggedCount = Object.values(flagged).filter(Boolean).length;

  // ==================== FULL-SCREEN LOADING SCREEN ====================
  if (booting) {
    return (
      <div className={`fixed inset-0 z-[100] flex flex-col items-center justify-center gap-6 ${darkMode ? 'bg-slate-950 text-white' : 'bg-slate-50 text-slate-900'}`}>
        <div className="relative">
          <div className="w-20 h-20 rounded-3xl bg-indigo-600 text-white flex items-center justify-center shadow-2xl shadow-indigo-500/30 animate-bounce">
            <BookOpen className="w-10 h-10" />
          </div>
          <span className="absolute -bottom-2 -right-2 w-7 h-7 rounded-full bg-emerald-500 border-4 border-white dark:border-slate-950 flex items-center justify-center">
            <Loader2 className="w-3.5 h-3.5 text-white animate-spin" />
          </span>
        </div>
        <div className="text-center space-y-1.5">
          <h1 className="text-2xl font-extrabold tracking-tight">Exam Hall</h1>
          <p className={`text-sm font-medium ${darkMode ? 'text-slate-400' : 'text-slate-500'}`}>
            Preparing your exams and question banks...
          </p>
        </div>
        <div className={`w-48 h-1.5 rounded-full overflow-hidden ${darkMode ? 'bg-slate-800' : 'bg-slate-200'}`}>
          <div className="h-full w-2/3 bg-indigo-600 rounded-full animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <div className={`min-h-screen font-sans antialiased flex flex-col transition-colors duration-200 ${t.page}`}>
      {/* Global API Busy Overlay */}
      {busyMessage && (
        <div className="fixed inset-0 z-[90] bg-slate-950/45 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className={`rounded-2xl border px-6 py-4 shadow-2xl flex items-center gap-3.5 ${t.card}`}>
            <Loader2 className="w-5 h-5 text-indigo-500 animate-spin shrink-0" />
            <span className={`text-sm font-semibold ${t.textMain}`}>{busyMessage}</span>
          </div>
        </div>
      )}

      {/* Top Navigation */}
      {view !== 'runner' && (
        <header className={`sticky top-0 z-40 backdrop-blur border-b ${t.header}`}>
          <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
            <button type="button" onClick={() => { setView('dashboard'); loadLiveExams().catch(() => {}); }} className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-sm">
                <BookOpen className="w-5 h-5" />
              </div>
              <div className="text-left">
                <span className={`font-bold text-lg tracking-tight block leading-none ${t.textMain}`}>Exam Hall</span>
                <span className={`text-[11px] font-medium hidden sm:block ${t.textSub}`}>Live Online Exams</span>
              </div>
            </button>

            <nav className="hidden md:flex items-center gap-1">
              <button
                type="button"
                onClick={() => { setView('dashboard'); loadLiveExams().catch(() => {}); }}
                className={`px-3.5 py-2 rounded-lg text-sm font-medium ${view === 'dashboard' ? t.navActive : t.navIdle}`}
              >
                Live Exams
              </button>
              {studentToken && (
                <button
                  type="button"
                  onClick={() => { loadProfile(); setView('profile'); }}
                  className={`px-3.5 py-2 rounded-lg text-sm font-medium ${view === 'profile' ? t.navActive : t.navIdle}`}
                >
                  My Profile
                </button>
              )}
              {adminSession && (
                <button
                  type="button"
                  onClick={openAdminPanel}
                  className={`px-3.5 py-2 rounded-lg text-sm font-medium flex items-center gap-1.5 ${view === 'admin' ? 'bg-indigo-600 text-white' : t.navIdle}`}
                >
                  <ShieldCheck className="w-4 h-4" /> Admin Panel
                </button>
              )}
            </nav>

            <div className="hidden md:flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDarkMode((v) => !v)}
                className={`p-2 rounded-lg border ${t.ghost}`}
                title="Toggle Light / Dark mode"
              >
                {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
              </button>
              {!studentToken ? (
                <button
                  type="button"
                  onClick={() => { setView('student-auth'); setAuthError(''); }}
                  className={`px-3.5 py-2 rounded-lg text-sm font-medium ${t.navIdle}`}
                >
                  Student Login
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => { loadProfile(); setView('profile'); }}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-semibold ${t.soft} ${t.textMain}`}
                >
                  <User className="w-3.5 h-3.5 text-indigo-500" />
                  {profile?.name || `Roll ${profile?.roll || ''}`}
                </button>
              )}
              <button
                type="button"
                onClick={openAdminPanel}
                className="px-3.5 py-2 rounded-lg text-sm font-semibold bg-slate-900 text-white hover:bg-slate-800 border border-slate-700 flex items-center gap-1.5"
              >
                <ShieldCheck className="w-4 h-4" /> Admin Login
              </button>
              {studentToken && (
                <button type="button" onClick={handleStudentLogout} className={`p-2 rounded-lg ${t.navIdle} hover:text-rose-500`} title="Sign out">
                  <LogOut className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex md:hidden items-center gap-1.5">
              <button type="button" onClick={() => setDarkMode((v) => !v)} className={`p-2 rounded-lg border ${t.ghost}`}>
                {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
              </button>
              <button type="button" onClick={() => setMobileMenuOpen((v) => !v)} className={`p-2 rounded-lg ${t.navIdle}`}>
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          </div>

          {mobileMenuOpen && (
            <div className={`md:hidden border-t px-4 py-3 space-y-1.5 ${t.header}`}>
              <button type="button" onClick={() => { setView('dashboard'); setMobileMenuOpen(false); }} className={`w-full text-left px-3 py-2 rounded-lg text-sm font-medium ${t.navIdle}`}>
                Live Exams
              </button>
              {studentToken ? (
                <button type="button" onClick={() => { loadProfile(); setView('profile'); setMobileMenuOpen(false); }} className={`w-full text-left px-3 py-2 rounded-lg text-sm font-medium ${t.navIdle}`}>
                  My Profile
                </button>
              ) : (
                <button type="button" onClick={() => { setView('student-auth'); setMobileMenuOpen(false); }} className={`w-full text-left px-3 py-2 rounded-lg text-sm font-medium ${t.navIdle}`}>
                  Student Login / Register
                </button>
              )}
              <button type="button" onClick={() => { openAdminPanel(); setMobileMenuOpen(false); }} className="w-full text-left px-3 py-2 rounded-lg text-sm font-semibold bg-slate-900 text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4" /> Admin Login
              </button>
              {studentToken && (
                <button type="button" onClick={handleStudentLogout} className="w-full text-left px-3 py-2 rounded-lg text-sm font-medium text-rose-500">
                  Sign Out
                </button>
              )}
            </div>
          )}
        </header>
      )}

      <main className="flex-1">
        {/* ================= LIVE EXAMS DASHBOARD ================= */}
        {view === 'dashboard' && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-10">
            <section className="rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white p-7 sm:p-12 shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="space-y-3 max-w-xl">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-xs font-medium text-indigo-200">
                  <Sparkles className="w-3.5 h-3.5" /> Exam Hall · Powered by PostgreSQL
                </span>
                <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">Live Exams Ready to Start</h1>
                <p className="text-slate-300 text-sm sm:text-base">
                  All questions on one smooth scrollable sheet, automatic saving, shuffled banks, and smart retakes that carry over incorrect or skipped questions.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                {!studentToken && (
                  <button
                    type="button"
                    onClick={() => setView('student-auth')}
                    className="px-5 py-3 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-semibold text-sm flex items-center gap-2"
                  >
                    Student Login / Register <ArrowRight className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={openAdminPanel}
                  className="px-5 py-3 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white font-semibold text-sm flex items-center gap-2"
                >
                  <ShieldCheck className="w-4 h-4" /> Admin Login
                </button>
              </div>
            </section>

            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className={`text-2xl font-bold ${t.textMain}`}>Open Exams ({liveExams.length})</h2>
                <button type="button" onClick={() => { setBusyMessage('Refreshing exams...'); loadLiveExams().finally(() => setBusyMessage('')); }} className={`px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1 ${t.ghost}`}>
                  <RefreshCw className="w-3.5 h-3.5" /> Refresh
                </button>
              </div>

              {liveExams.length === 0 ? (
                <div className={`rounded-2xl border p-12 text-center space-y-2 ${t.card}`}>
                  <BookOpen className={`w-8 h-8 mx-auto ${t.textSub}`} />
                  <h3 className={`font-bold text-lg ${t.textMain}`}>No live exams right now</h3>
                  <p className={`text-sm ${t.textSub}`}>Teachers can open an exam and assign Question Banks from the Admin Panel.</p>
                </div>
              ) : (
                <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {liveExams.map((ex) => {
                    const lastAttempt = profile?.history?.find((h) => h.exam === ex.id);
                    const canRetake = !lastAttempt || lastAttempt.retake;
                    return (
                      <div key={ex.id} className={`rounded-2xl border p-6 flex flex-col justify-between gap-5 ${t.card}`}>
                        <div className="space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-600">Live</span>
                            {ex.needCode && (
                              <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-500/15 text-amber-600 flex items-center gap-1">
                                <Lock className="w-3 h-3" /> Code Required
                              </span>
                            )}
                          </div>
                          <h3 className={`text-lg font-bold ${t.textMain}`}>{ex.title}</h3>
                          <div className={`flex flex-wrap gap-3 text-xs font-medium ${t.textSub}`}>
                            <span className="flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> {ex.minutes} min</span>
                            <span className="flex items-center gap-1"><FileText className="w-3.5 h-3.5" /> {ex.count} Qs</span>
                            {ex.negative > 0 && <span className="text-rose-500">−{ex.negative} wrong</span>}
                          </div>
                        </div>

                        <div className="space-y-2">
                          {lastAttempt?.done && (
                            <div className={`flex items-center justify-between text-xs px-3 py-2 rounded-lg border ${t.soft}`}>
                              <span className={t.textSub}>Last score</span>
                              <span className={`font-bold ${t.textMain}`}>{lastAttempt.score} / {lastAttempt.total}</span>
                            </div>
                          )}
                          <button
                            type="button"
                            disabled={!canRetake && lastAttempt?.done}
                            onClick={() => handleOpenExam(ex)}
                            className={`w-full py-2.5 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-colors ${
                              canRetake || !lastAttempt?.done
                                ? 'bg-indigo-600 hover:bg-indigo-700 text-white'
                                : 'bg-slate-500/20 text-slate-400 cursor-not-allowed'
                            }`}
                          >
                            {lastAttempt?.done ? (canRetake ? <><RefreshCw className="w-4 h-4" /> Retake Exam</> : <><Lock className="w-4 h-4" /> Retake Locked</>) : <><Play className="w-4 h-4" /> Start Exam</>}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        {/* ================= STUDENT AUTH ================= */}
        {view === 'student-auth' && (
          <div className="max-w-md mx-auto px-4 py-12">
            <div className={`rounded-3xl border p-7 space-y-6 ${t.card}`}>
              {newAccountInfo ? (
                <div className="space-y-5 text-center">
                  <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 text-emerald-600 flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-8 h-8" />
                  </div>
                  <h2 className={`text-2xl font-bold ${t.textMain}`}>Account Created!</h2>
                  <p className={`text-sm ${t.textBody}`}>Save your Roll Number and Recovery Code. You will need them to sign in or reset your password.</p>
                  <div className={`rounded-2xl border p-4 space-y-2 text-left font-mono text-sm ${t.soft}`}>
                    <div><span className={t.textSub}>Roll Number:</span> <strong className={t.textMain}>{newAccountInfo.roll}</strong></div>
                    <div><span className={t.textSub}>Recovery Code:</span> <strong className="text-indigo-500">{newAccountInfo.code}</strong></div>
                  </div>
                  <button type="button" onClick={() => { setNewAccountInfo(null); setView('dashboard'); }} className="w-full py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold">
                    Continue to Live Exams
                  </button>
                </div>
              ) : (
                <>
                  <div className="text-center space-y-1">
                    <h1 className={`text-2xl font-bold ${t.textMain}`}>Student Portal</h1>
                    <p className={`text-sm ${t.textSub}`}>Sign in with your Roll Number or register a new account.</p>
                  </div>
                  <div className={`grid grid-cols-3 p-1 rounded-xl border ${t.soft}`}>
                    {[{ id: 'signin', label: 'Sign In' }, { id: 'register', label: 'Register' }, { id: 'reset', label: 'Reset' }].map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => { setAuthTab(tab.id); setAuthError(''); }}
                        className={`py-2 rounded-lg text-xs font-semibold ${authTab === tab.id ? 'bg-indigo-600 text-white' : t.textBody}`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  {authTab === 'signin' && (
                    <form onSubmit={handleSignin} className="space-y-4">
                      <div>
                        <label className={`text-xs font-semibold ${t.textBody}`}>Roll Number</label>
                        <input required type="text" value={signinForm.roll} onChange={(e) => setSigninForm((p) => ({ ...p, roll: e.target.value }))} placeholder="e.g. 1" className={`w-full mt-1 px-3.5 py-2.5 rounded-xl border text-sm ${t.input}`} />
                      </div>
                      <div>
                        <label className={`text-xs font-semibold ${t.textBody}`}>Password</label>
                        <input required type="password" value={signinForm.password} onChange={(e) => setSigninForm((p) => ({ ...p, password: e.target.value }))} placeholder="••••••••" className={`w-full mt-1 px-3.5 py-2.5 rounded-xl border text-sm ${t.input}`} />
                      </div>
                      {authError && <p className="text-xs text-rose-500 bg-rose-500/10 px-3 py-2 rounded-lg">{authError}</p>}
                      <button type="submit" className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold">Sign In</button>
                    </form>
                  )}

                  {authTab === 'register' && (
                    <form onSubmit={handleRegister} className="space-y-4">
                      <div>
                        <label className={`text-xs font-semibold ${t.textBody}`}>Full Name</label>
                        <input required type="text" value={registerForm.name} onChange={(e) => setRegisterForm((p) => ({ ...p, name: e.target.value }))} placeholder="Your full name" className={`w-full mt-1 px-3.5 py-2.5 rounded-xl border text-sm ${t.input}`} />
                      </div>
                      <div>
                        <label className={`text-xs font-semibold ${t.textBody}`}>Password (min 6 characters)</label>
                        <input required minLength={6} type="password" value={registerForm.password} onChange={(e) => setRegisterForm((p) => ({ ...p, password: e.target.value }))} placeholder="Choose a password" className={`w-full mt-1 px-3.5 py-2.5 rounded-xl border text-sm ${t.input}`} />
                      </div>
                      {authError && <p className="text-xs text-rose-500 bg-rose-500/10 px-3 py-2 rounded-lg">{authError}</p>}
                      <button type="submit" className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold">Create Account</button>
                    </form>
                  )}

                  {authTab === 'reset' && (
                    <form onSubmit={handleResetPassword} className="space-y-4">
                      <div>
                        <label className={`text-xs font-semibold ${t.textBody}`}>Roll Number</label>
                        <input required type="text" value={resetForm.roll} onChange={(e) => setResetForm((p) => ({ ...p, roll: e.target.value }))} placeholder="e.g. 1" className={`w-full mt-1 px-3.5 py-2.5 rounded-xl border text-sm ${t.input}`} />
                      </div>
                      <div>
                        <label className={`text-xs font-semibold ${t.textBody}`}>Recovery Code</label>
                        <input required type="text" value={resetForm.code} onChange={(e) => setResetForm((p) => ({ ...p, code: e.target.value }))} placeholder="8-character code" className={`w-full mt-1 px-3.5 py-2.5 rounded-xl border text-sm uppercase ${t.input}`} />
                      </div>
                      <div>
                        <label className={`text-xs font-semibold ${t.textBody}`}>New Password</label>
                        <input required minLength={6} type="password" value={resetForm.password} onChange={(e) => setResetForm((p) => ({ ...p, password: e.target.value }))} placeholder="Min 6 characters" className={`w-full mt-1 px-3.5 py-2.5 rounded-xl border text-sm ${t.input}`} />
                      </div>
                      {authError && <p className="text-xs text-rose-500 bg-rose-500/10 px-3 py-2 rounded-lg">{authError}</p>}
                      <button type="submit" className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold">Reset Password</button>
                    </form>
                  )}
                </>
              )}
            </div>
          </div>
        )}

        {/* ================= STUDENT PROFILE & HISTORY ================= */}
        {view === 'profile' && profile && (
          <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
            <div className={`rounded-3xl border p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${t.card}`}>
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 rounded-2xl bg-indigo-500/15 text-indigo-500 flex items-center justify-center font-bold text-xl">
                  {profile.name.charAt(0).toUpperCase()}
                </div>
                <div>
                  <h1 className={`text-2xl font-bold ${t.textMain}`}>{profile.name}</h1>
                  <p className={`text-sm font-mono ${t.textSub}`}>Roll Number: {profile.roll}</p>
                </div>
              </div>
              <button type="button" onClick={() => setPwOpen(true)} className={`px-4 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 self-start ${t.ghost}`}>
                <KeyRound className="w-3.5 h-3.5" /> Change Password
              </button>
            </div>

            <div className={`rounded-3xl border overflow-hidden ${t.card}`}>
              <div className={`px-6 py-4 border-b font-bold text-sm ${t.border} ${t.textMain}`}>
                Exam History ({profile.history?.length || 0})
              </div>
              {(!profile.history || profile.history.length === 0) ? (
                <div className={`p-10 text-center text-sm ${t.textSub}`}>You haven&apos;t taken any exams yet.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className={`text-xs font-semibold ${t.thead}`}>
                      <tr>
                        <th className="px-6 py-3">Exam</th>
                        <th className="px-6 py-3">Score</th>
                        <th className="px-6 py-3">Rank</th>
                        <th className="px-6 py-3">Action</th>
                      </tr>
                    </thead>
                    <tbody className={`divide-y ${t.divider}`}>
                      {profile.history.map((h) => (
                        <tr key={h.token} className={t.rowHover}>
                          <td className={`px-6 py-3 font-semibold ${t.textMain}`}>{h.title}</td>
                          <td className={`px-6 py-3 ${t.textBody}`}>{h.done ? `${h.score} / ${h.total}` : 'In progress'}</td>
                          <td className={`px-6 py-3 ${t.textSub}`}>{h.rank || '—'}</td>
                          <td className="px-6 py-3">
                            {h.retake ? (
                              <button type="button" onClick={() => beginExamRequest(h.exam, '')} className="px-3 py-1 rounded-lg bg-indigo-600 text-white text-xs font-semibold flex items-center gap-1">
                                <RefreshCw className="w-3 h-3" /> Retake
                              </button>
                            ) : h.done ? (
                              <span className={`text-xs ${t.textSub}`}>Completed</span>
                            ) : (
                              <button type="button" onClick={() => beginExamRequest(h.exam, '')} className="px-3 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold">Resume</button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================= ALL-QUESTIONS SCROLLABLE EXAM RUNNER ================= */}
        {view === 'runner' && attempt && (
          <div className={`min-h-screen flex flex-col ${t.page}`}>
            <div className={`sticky top-0 z-30 border-b px-4 sm:px-6 h-16 flex items-center justify-between gap-3 ${t.header}`}>
              <div className="min-w-0">
                <h2 className={`font-bold text-sm sm:text-base truncate ${t.textMain}`}>{attempt.title}</h2>
                <div className={`flex items-center gap-3 text-[11px] font-medium ${t.textSub}`}>
                  <span className="text-emerald-500 flex items-center gap-1"><Check className="w-3 h-3" /> {saveLabel}</span>
                  <span>{answeredCount}/{attempt.paper.length} answered</span>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button type="button" onClick={() => setDarkMode((v) => !v)} className={`p-2 rounded-xl border ${t.ghost}`}>
                  {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
                </button>
                <div className={`px-3 py-1.5 rounded-xl font-mono text-sm font-bold flex items-center gap-1.5 border ${secondsLeft <= 120 ? 'bg-rose-500/15 text-rose-500 border-rose-500/40 animate-pulse' : `${t.soft} ${t.textMain}`}`}>
                  <Clock className="w-4 h-4" /> {formatTime(secondsLeft)}
                </div>
                <button type="button" onClick={() => setPaletteOpen((v) => !v)} className={`p-2 rounded-xl border lg:hidden ${t.ghost}`}>
                  <Grid className="w-4 h-4" />
                </button>
                <button type="button" onClick={() => setSubmitModalOpen(true)} className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold">
                  Submit
                </button>
              </div>
            </div>

            <div className={`h-1 w-full ${darkMode ? 'bg-slate-800' : 'bg-slate-200'}`}>
              <div className="h-full bg-indigo-600 transition-all duration-300" style={{ width: `${(answeredCount / Math.max(1, attempt.paper.length)) * 100}%` }} />
            </div>

            <div className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 grid lg:grid-cols-[1fr_290px] gap-6 items-start">
              <div className="space-y-5">
                {attempt.paper.map((q, qIdx) => {
                  const picked = [].concat(attempt.answers?.[qIdx] ?? []);
                  const isFlagged = Boolean(flagged[qIdx]);
                  return (
                    <div
                      key={qIdx}
                      ref={(el) => { qRefs.current[qIdx] = el; }}
                      className={`rounded-3xl border p-5 sm:p-7 space-y-4 ${t.card} ${activeQIdx === qIdx ? 'border-indigo-500/70' : ''}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-1 rounded-lg bg-indigo-500/15 text-indigo-500 text-xs font-bold">Q{qIdx + 1}</span>
                          <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${q.multi ? 'bg-purple-500/15 text-purple-500' : `${t.soft} ${t.textSub}`}`}>
                            {q.multi ? 'Select multiple' : 'Single choice'}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          {picked.length > 0 && (
                            <button type="button" onClick={() => handleClearOption(qIdx)} className="text-xs font-semibold text-rose-500 px-2 py-1 rounded-lg hover:bg-rose-500/10">
                              Clear
                            </button>
                          )}
                          <button type="button" onClick={() => setFlagged((p) => ({ ...p, [qIdx]: !p[qIdx] }))} className={`px-2.5 py-1 rounded-xl text-xs font-semibold border flex items-center gap-1 ${isFlagged ? 'bg-amber-500/20 border-amber-400 text-amber-500' : t.ghost}`}>
                            <Flag className="w-3.5 h-3.5" /> {isFlagged ? 'Marked' : 'Flag'}
                          </button>
                        </div>
                      </div>
                      <h3 className={`text-base sm:text-lg font-semibold leading-relaxed ${t.textMain}`}>{q.text}</h3>
                      <div className="space-y-2.5">
                        {q.options.map((opt, oi) => {
                          const selected = picked.includes(oi);
                          return (
                            <button
                              key={oi}
                              type="button"
                              onClick={() => handleSelectOption(qIdx, oi, q.multi)}
                              className={`w-full text-left p-3.5 rounded-2xl border-2 transition-all flex items-center gap-3.5 ${
                                selected ? 'border-indigo-500 bg-indigo-500/10' : darkMode ? 'border-slate-700 hover:bg-slate-800/70' : 'border-slate-200 hover:bg-slate-50'
                              }`}
                            >
                              <span className={`w-8 h-8 font-bold text-xs flex items-center justify-center shrink-0 ${q.multi ? 'rounded-lg' : 'rounded-full'} ${selected ? 'bg-indigo-600 text-white' : darkMode ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-700'}`}>
                                {selected && q.multi ? <Check className="w-4 h-4" /> : getLetter(oi)}
                              </span>
                              <span className={`flex-1 text-sm sm:text-base font-medium ${t.textMain}`}>{opt}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}

                <div className={`rounded-3xl border p-6 flex flex-col sm:flex-row items-center justify-between gap-4 ${t.card}`}>
                  <div>
                    <div className={`font-bold ${t.textMain}`}>Finished all questions?</div>
                    <div className={`text-xs ${t.textSub}`}>{answeredCount} of {attempt.paper.length} answered · {flaggedCount} flagged</div>
                  </div>
                  <button type="button" onClick={() => setSubmitModalOpen(true)} className="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4" /> Review & Submit
                  </button>
                </div>
              </div>

              <aside className={`rounded-3xl border p-5 space-y-4 lg:sticky lg:top-20 max-h-[80vh] overflow-y-auto ${t.card} ${paletteOpen ? 'block' : 'hidden lg:block'}`}>
                <div>
                  <h4 className={`font-bold text-sm ${t.textMain}`}>Question Navigator</h4>
                  <p className={`text-xs ${t.textSub}`}>Tap a number to jump.</p>
                </div>
                <div className="grid grid-cols-5 gap-2">
                  {attempt.paper.map((_, idx) => {
                    const isAns = [].concat(attempt.answers?.[idx] ?? []).length > 0;
                    const isFlag = Boolean(flagged[idx]);
                    let cls = darkMode ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600';
                    if (isFlag) cls = 'bg-amber-400 text-slate-950 font-bold';
                    else if (isAns) cls = 'bg-emerald-500 text-white font-bold';
                    return (
                      <button key={idx} type="button" onClick={() => scrollToQ(idx)} className={`h-9 rounded-xl text-xs font-semibold ${cls} ${activeQIdx === idx ? 'ring-2 ring-offset-1 ring-indigo-500' : ''}`}>
                        {idx + 1}
                      </button>
                    );
                  })}
                </div>
              </aside>
            </div>
          </div>
        )}

        {/* ================= RESULT VIEW ================= */}
        {view === 'result' && resultData && (
          <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
            <div className={`rounded-3xl border p-6 sm:p-8 space-y-6 ${t.card}`}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${resultData.passed ? 'bg-emerald-500/15 text-emerald-600' : 'bg-rose-500/15 text-rose-500'}`}>
                    {resultData.passed ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                    {resultData.passed ? 'PASSED' : 'FAILED'}
                  </span>
                  <h1 className={`text-2xl sm:text-3xl font-bold mt-2 ${t.textMain}`}>{resultData.name}&apos;s Result</h1>
                </div>
                <div className="text-left sm:text-right">
                  <div className="text-4xl font-extrabold text-indigo-500">{resultData.score} / {resultData.total}</div>
                  <div className={`text-xs font-semibold ${t.textSub}`}>Right: {resultData.right} · Wrong: {resultData.wrong} · Total: {resultData.n}</div>
                </div>
              </div>
              <button type="button" onClick={() => { setView('dashboard'); loadLiveExams().catch(() => {}); }} className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold">
                Back to Live Exams
              </button>
            </div>

            {resultData.review && (
              <div className="space-y-3">
                <h2 className={`text-lg font-bold ${t.textMain}`}>Answer Review</h2>
                {resultData.review.map((q, i) => {
                  const chosen = [].concat(q.chosen ?? []);
                  const ok = chosen.length > 0 && String([...chosen].sort()) === String([...q.answer].sort());
                  return (
                    <div key={i} className={`rounded-2xl border p-5 space-y-2 ${t.card}`}>
                      <div className="flex items-start justify-between gap-3">
                        <p className={`font-semibold text-sm sm:text-base ${t.textMain}`}>{i + 1}. {q.text}</p>
                        <span className={`px-2 py-0.5 rounded-full text-xs font-bold shrink-0 ${chosen.length === 0 ? `${t.soft} ${t.textSub}` : ok ? 'bg-emerald-500/15 text-emerald-600' : 'bg-rose-500/15 text-rose-500'}`}>
                          {chosen.length === 0 ? 'Skipped' : ok ? 'Correct' : 'Wrong'}
                        </span>
                      </div>
                      <div className="text-xs space-y-1">
                        <div className={t.textBody}>Your answer: <strong>{chosen.length ? chosen.map((idx) => `${getLetter(idx)}. ${q.options[idx]}`).join(' | ') : '—'}</strong></div>
                        <div className="text-emerald-600">Correct: <strong>{q.answer.map((idx) => `${getLetter(idx)}. ${q.options[idx]}`).join(' | ')}</strong></div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ================= ADMIN LOGIN ================= */}
        {view === 'admin-login' && (
          <div className="max-w-md mx-auto px-4 py-14">
            <div className="bg-slate-900 text-white rounded-3xl p-8 shadow-xl border border-slate-800 space-y-6">
              <div className="text-center space-y-2">
                <div className="w-14 h-14 rounded-2xl bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 flex items-center justify-center mx-auto">
                  <ShieldCheck className="w-7 h-7" />
                </div>
                <h1 className="text-2xl font-bold">Admin Login</h1>
                <p className="text-sm text-slate-400">Uses your <code className="text-indigo-300">ADMIN_PASSWORD</code> environment variable.</p>
              </div>
              <form onSubmit={handleAdminLogin} className="space-y-4">
                <div className="relative">
                  <input
                    required
                    type={showAdminPass ? 'text' : 'password'}
                    value={adminPass}
                    onChange={(e) => setAdminPass(e.target.value)}
                    placeholder="Enter admin password"
                    className="w-full px-3.5 py-2.5 pr-10 rounded-xl bg-slate-800 border border-slate-700 text-white text-sm"
                  />
                  <button type="button" onClick={() => setShowAdminPass((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400">
                    {showAdminPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {adminError && <p className="text-xs text-rose-300 bg-rose-500/15 px-3 py-2 rounded-lg">{adminError}</p>}
                <button type="submit" className="w-full py-2.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-sm font-semibold">
                  Enter Admin Panel
                </button>
              </form>
            </div>
          </div>
        )}

        {/* ================= ADMIN CONSOLE ================= */}
        {view === 'admin' && adminData && settingsDraft && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="text-xs font-bold text-indigo-500 uppercase tracking-wider flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4" /> Admin Console
                </div>
                <h1 className={`text-2xl sm:text-3xl font-bold ${t.textMain}`}>Manage Exam Hall</h1>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={handleBackup} className={`px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 ${t.ghost}`}>
                  <Download className="w-4 h-4" /> Backup JSON
                </button>
                <button type="button" onClick={handleAdminLogout} className="px-3.5 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold flex items-center gap-1.5">
                  <LogOut className="w-4 h-4" /> Sign Out
                </button>
              </div>
            </div>

            <div className={`flex flex-wrap gap-1.5 border-b pb-3 ${t.border}`}>
              {[
                { id: 'settings', label: 'Exam & Settings', icon: FileText },
                { id: 'banks', label: `Question Banks (${adminData.banks?.length || 0})`, icon: Database },
                { id: 'results', label: `Results (${adminData.results?.length || 0})`, icon: Award },
                { id: 'students', label: `Students (${adminData.students?.length || 0})`, icon: Users },
              ].map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setAdminTab(tab.id)}
                    className={`px-3.5 py-2 rounded-xl text-sm font-semibold flex items-center gap-1.5 ${adminTab === tab.id ? 'bg-indigo-600 text-white' : t.navIdle}`}
                  >
                    <Icon className="w-4 h-4" /> {tab.label}
                  </button>
                );
              })}
            </div>

            {/* ADMIN: EXAM SETTINGS */}
            {adminTab === 'settings' && (
              <div className="grid lg:grid-cols-[280px_1fr] gap-6">
                <div className={`rounded-2xl border p-4 space-y-3 self-start ${t.card}`}>
                  <div className={`text-xs font-bold uppercase ${t.textSub}`}>Select Exam</div>
                  <div className="space-y-1.5 max-h-64 overflow-y-auto">
                    {adminData.exams.map((ex) => (
                      <button
                        key={ex.id}
                        type="button"
                        onClick={() => adminCall({ exam: ex.id }, 'Loading exam...')}
                        className={`w-full text-left px-3 py-2 rounded-xl text-xs font-semibold ${adminData.exam === ex.id ? 'bg-indigo-600 text-white' : t.navIdle}`}
                      >
                        {ex.title}
                      </button>
                    ))}
                  </div>
                  <form onSubmit={handleCreateExam} className={`pt-3 border-t space-y-2 ${t.border}`}>
                    <input type="text" value={newExamTitle} onChange={(e) => setNewExamTitle(e.target.value)} placeholder="New exam title..." className={`w-full px-3 py-2 rounded-xl border text-xs ${t.input}`} />
                    <button type="submit" className="w-full py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold flex items-center justify-center gap-1">
                      <Plus className="w-3.5 h-3.5" /> Create Exam
                    </button>
                  </form>
                </div>

                <form onSubmit={handleSaveSettings} className={`rounded-2xl border p-6 space-y-5 ${t.card}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className={`font-bold text-lg ${t.textMain}`}>Exam Settings</h2>
                    <button type="button" onClick={() => adminCall({ do: 'archive', exam: adminData.exam }, 'Updating archive status...')} className={`px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1 ${t.ghost}`}>
                      <Archive className="w-3.5 h-3.5" /> {adminData.archived ? 'Restore Exam' : 'Archive Exam'}
                    </button>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <label className={`text-xs font-semibold ${t.textBody}`}>Title</label>
                      <input type="text" value={settingsDraft.title} onChange={(e) => setSettingsDraft((p) => ({ ...p, title: e.target.value }))} className={`w-full mt-1 px-3 py-2 rounded-xl border text-sm ${t.input}`} />
                    </div>
                    <div>
                      <label className={`text-xs font-semibold ${t.textBody}`}>Exam Code (optional)</label>
                      <input type="text" value={settingsDraft.code} onChange={(e) => setSettingsDraft((p) => ({ ...p, code: e.target.value }))} placeholder="Leave blank for open access" className={`w-full mt-1 px-3 py-2 rounded-xl border text-sm ${t.input}`} />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                    {[
                      { key: 'minutes', label: 'Minutes' },
                      { key: 'count', label: 'Questions' },
                      { key: 'pass', label: 'Pass %' },
                      { key: 'marks', label: 'Marks/Q' },
                      { key: 'negative', label: 'Negative' },
                    ].map((f) => (
                      <div key={f.key}>
                        <label className={`text-xs font-semibold ${t.textBody}`}>{f.label}</label>
                        <input type="number" step="any" value={settingsDraft[f.key]} onChange={(e) => setSettingsDraft((p) => ({ ...p, [f.key]: e.target.value }))} className={`w-full mt-1 px-3 py-2 rounded-xl border text-sm ${t.input}`} />
                      </div>
                    ))}
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className={`text-xs font-semibold ${t.textBody}`}>Select Question Bank(s)</label>
                      <span className="text-xs font-semibold text-indigo-500">Available pool: {adminData.available} Qs</span>
                    </div>
                    <div className={`rounded-xl border p-3 grid sm:grid-cols-2 gap-2 ${t.soft}`}>
                      {adminData.banks.length === 0 && <div className={`text-xs ${t.textSub}`}>No banks yet. Create one in the Question Banks tab.</div>}
                      {adminData.banks.map((b) => (
                        <label key={b.id} className="flex items-center justify-between gap-2 text-xs cursor-pointer px-2 py-1.5 rounded-lg hover:bg-indigo-500/10">
                          <span className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={selectedBankIds.includes(b.id)}
                              onChange={() => setSelectedBankIds((prev) => prev.includes(b.id) ? prev.filter((i) => i !== b.id) : [...prev, b.id])}
                              className="rounded text-indigo-600"
                            />
                            <span className={`font-semibold ${t.textMain}`}>{b.name}</span>
                          </span>
                          <span className={t.textSub}>{b.n} Qs</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-3 text-xs font-medium">
                    {[
                      { key: 'open', label: 'Exam is LIVE (visible to students)' },
                      { key: 'shuffleQ', label: 'Shuffle questions randomly' },
                      { key: 'shuffleO', label: 'Shuffle answer options' },
                      { key: 'review', label: 'Allow answer review after submit' },
                    ].map((opt) => (
                      <label key={opt.key} className={`flex items-center gap-2 cursor-pointer ${t.textBody}`}>
                        <input type="checkbox" checked={Boolean(settingsDraft[opt.key])} onChange={(e) => setSettingsDraft((p) => ({ ...p, [opt.key]: e.target.checked }))} className="rounded text-indigo-600" />
                        {opt.label}
                      </label>
                    ))}
                  </div>

                  <button type="submit" className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold flex items-center gap-2">
                    <Save className="w-4 h-4" /> Save Exam Settings
                  </button>
                </form>
              </div>
            )}

            {/* ADMIN: QUESTION BANKS */}
            {adminTab === 'banks' && (
              <div className="grid lg:grid-cols-[280px_1fr] gap-6">
                <div className={`rounded-2xl border p-4 space-y-3 self-start ${t.card}`}>
                  <div className={`text-xs font-bold uppercase ${t.textSub}`}>Question Banks</div>
                  <div className="space-y-1.5">
                    {adminData.banks.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => { setSelectedQIds([]); adminCall({ exam: adminData.exam, bank: b.id }, 'Loading bank...'); }}
                        className={`w-full text-left px-3 py-2 rounded-xl text-xs font-semibold flex justify-between ${adminData.bank === b.id ? 'bg-indigo-600 text-white' : t.navIdle}`}
                      >
                        <span className="truncate">{b.name}</span>
                        <span className="opacity-75">{b.n}</span>
                      </button>
                    ))}
                  </div>
                  <form onSubmit={handleCreateBank} className={`pt-3 border-t space-y-2 ${t.border}`}>
                    <input type="text" value={newBankName} onChange={(e) => setNewBankName(e.target.value)} placeholder="New bank name..." className={`w-full px-3 py-2 rounded-xl border text-xs ${t.input}`} />
                    <button type="submit" className="w-full py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold flex items-center justify-center gap-1">
                      <Plus className="w-3.5 h-3.5" /> Create Bank
                    </button>
                  </form>
                </div>

                <div className="space-y-4">
                  {adminData.bank && (
                    <div className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 ${t.card}`}>
                      <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                        <input type="text" value={renameBankName} onChange={(e) => setRenameBankName(e.target.value)} className={`flex-1 px-3 py-1.5 rounded-xl border text-sm font-semibold ${t.input}`} />
                        <button type="button" onClick={handleRenameBank} className={`px-3 py-1.5 rounded-xl border text-xs font-semibold ${t.ghost}`}>Rename</button>
                        <button type="button" onClick={handleDeleteBank} className="p-2 rounded-xl border border-rose-500/30 text-rose-500 hover:bg-rose-500/10" title="Delete bank"><Trash2 className="w-4 h-4" /></button>
                      </div>
                      <div className="flex gap-2">
                        <button type="button" onClick={openNewSingleQ} className={`px-3.5 py-2 rounded-xl border text-xs font-semibold ${t.ghost}`}>+ Single Q</button>
                        <button type="button" onClick={() => { setEditingQId(null); setQModalMode('bulk'); setQModalOpen(true); }} className="px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold flex items-center gap-1.5"><ListPlus className="w-4 h-4" /> Bulk Import</button>
                      </div>
                    </div>
                  )}

                  {adminData.questions.length > 0 && (
                    <div className={`rounded-2xl border px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 ${t.card}`}>
                      <label className={`flex items-center gap-2.5 text-xs font-semibold cursor-pointer ${t.textBody}`}>
                        <input
                          type="checkbox"
                          checked={adminData.questions.length > 0 && selectedQIds.length === adminData.questions.length}
                          onChange={(e) =>
                            setSelectedQIds(e.target.checked ? adminData.questions.map((q) => q.id) : [])
                          }
                          className="w-4 h-4 rounded text-indigo-600"
                        />
                        Select All ({selectedQIds.length} of {adminData.questions.length} selected)
                      </label>
                      {selectedQIds.length > 0 && (
                        <button
                          type="button"
                          onClick={handleBulkDeleteQ}
                          className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold flex items-center gap-1.5"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Delete Selected ({selectedQIds.length})
                        </button>
                      )}
                    </div>
                  )}

                  <div className="space-y-3">
                    {adminData.questions.map((q, idx) => {
                      const isSel = selectedQIds.includes(q.id);
                      return (
                      <div key={q.id} className={`rounded-2xl border p-5 space-y-2.5 transition-colors ${t.card} ${isSel ? 'border-indigo-500/70 ring-1 ring-indigo-500/30' : ''}`}>
                        <div className="flex items-start justify-between gap-3">
                          <label className="flex items-start gap-3 flex-1 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={isSel}
                              onChange={() => toggleSelectQ(q.id)}
                              className="mt-0.5 w-4 h-4 rounded text-indigo-600 shrink-0"
                            />
                            <p className={`font-semibold text-sm ${t.textMain}`}>{idx + 1}. {q.text}</p>
                          </label>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => startEditQ(q)}
                              className={`p-1.5 rounded-lg ${t.navIdle} hover:text-indigo-500`}
                              title="Edit question & answers"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => adminCall({ do: 'delete', exam: adminData.exam, bank: adminData.bank, id: q.id }, 'Deleting...')}
                              className={`p-1.5 rounded-lg ${t.navIdle} hover:text-rose-500`}
                              title="Delete question"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                        <div className="grid sm:grid-cols-2 gap-2">
                          {q.options.map((o, oi) => (
                            <div key={oi} className={`px-3 py-1.5 rounded-xl text-xs border ${q.answer.includes(oi) ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 font-semibold' : `${t.soft} ${t.textBody}`}`}>
                              {getLetter(oi)}. {o} {q.answer.includes(oi) && '✓'}
                            </div>
                          ))}
                        </div>
                      </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* ADMIN: RESULTS */}
            {adminTab === 'results' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
                    <select
                      value={adminData.exam}
                      onChange={(e) => adminCall({ exam: e.target.value }, 'Loading exam results...')}
                      className={`px-3.5 py-2 rounded-xl border text-sm font-semibold ${t.input}`}
                    >
                      {adminData.exams.map((ex) => (
                        <option key={ex.id} value={ex.id}>{ex.title}</option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={resultSearch}
                      onChange={(e) => setResultSearch(e.target.value)}
                      placeholder="Search roll or name..."
                      className={`px-3.5 py-2 rounded-xl border text-sm w-full sm:w-56 ${t.input}`}
                    />
                  </div>
                  <button type="button" onClick={handleExportResultsCSV} className={`px-4 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 ${t.ghost}`}>
                    <Download className="w-4 h-4" /> Export CSV
                  </button>
                </div>
                <div className={`rounded-2xl border overflow-hidden ${t.card}`}>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className={`text-xs font-semibold ${t.thead}`}>
                        <tr>
                          <th className="px-5 py-3">Roll</th>
                          <th className="px-5 py-3">Student</th>
                          <th className="px-5 py-3">Score</th>
                          <th className="px-5 py-3">Status</th>
                          <th className="px-5 py-3">Retake</th>
                        </tr>
                      </thead>
                      <tbody className={`divide-y ${t.divider}`}>
                        {adminData.results
                          .filter((r) => !resultSearch || r.name.toLowerCase().includes(resultSearch.toLowerCase()) || String(r.roll).includes(resultSearch))
                          .map((r) => (
                            <tr key={r.token} className={t.rowHover}>
                              <td className={`px-5 py-3 font-mono text-xs ${t.textBody}`}>{r.roll}</td>
                              <td className={`px-5 py-3 font-semibold ${t.textMain}`}>{r.name}</td>
                              <td className={`px-5 py-3 ${t.textBody}`}>{r.done ? `${r.score} / ${r.total}` : 'Running'}</td>
                              <td className="px-5 py-3">
                                <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${r.passed ? 'bg-emerald-500/15 text-emerald-600' : 'bg-rose-500/15 text-rose-500'}`}>
                                  {r.done ? (r.passed ? 'Passed' : 'Failed') : 'In progress'}
                                </span>
                              </td>
                              <td className="px-5 py-3">
                                {r.retakeAllowed ? (
                                  <span className="text-xs font-semibold text-emerald-600">Retake Allowed ✓</span>
                                ) : (
                                  <button type="button" onClick={() => adminCall({ do: 'retake', exam: adminData.exam, token: r.token }, 'Allowing retake...')} className="px-3 py-1 rounded-lg bg-indigo-600 text-white text-xs font-semibold flex items-center gap-1">
                                    <RefreshCw className="w-3 h-3" /> Allow Retake
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* ADMIN: STUDENTS */}
            {adminTab === 'students' && (
              <div className="space-y-4">
                <input type="text" value={studentSearch} onChange={(e) => setStudentSearch(e.target.value)} placeholder="Search student roll or name..." className={`px-3.5 py-2 rounded-xl border text-sm w-full max-w-xs ${t.input}`} />
                <div className={`rounded-2xl border overflow-hidden ${t.card}`}>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className={`text-xs font-semibold ${t.thead}`}>
                        <tr>
                          <th className="px-5 py-3">Roll</th>
                          <th className="px-5 py-3">Name</th>
                          <th className="px-5 py-3">Attempts</th>
                          <th className="px-5 py-3">Status</th>
                          <th className="px-5 py-3">Actions</th>
                        </tr>
                      </thead>
                      <tbody className={`divide-y ${t.divider}`}>
                        {adminData.students
                          .filter((s) => !studentSearch || s.name.toLowerCase().includes(studentSearch.toLowerCase()) || String(s.roll).includes(studentSearch))
                          .map((s) => (
                            <tr key={s.roll} className={t.rowHover}>
                              <td className={`px-5 py-3 font-mono text-xs ${t.textBody}`}>{s.roll}</td>
                              <td className={`px-5 py-3 font-semibold ${t.textMain}`}>{s.name}</td>
                              <td className={`px-5 py-3 ${t.textBody}`}>{s.taken}</td>
                              <td className="px-5 py-3">
                                <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${s.closed ? 'bg-rose-500/15 text-rose-500' : 'bg-emerald-500/15 text-emerald-600'}`}>
                                  {s.closed ? 'Terminated' : 'Active'}
                                </span>
                              </td>
                              <td className="px-5 py-3 flex flex-wrap gap-2">
                                <button type="button" onClick={() => setStudentPwModal({ roll: s.roll, name: s.name, password: '' })} className={`px-2.5 py-1 rounded-lg border text-xs font-semibold ${t.ghost}`}>
                                  Reset PW
                                </button>
                                <button
                                  type="button"
                                  onClick={() => adminCall({ do: 'terminate', exam: adminData.exam, roll: s.roll }, s.closed ? 'Reinstating...' : 'Terminating...')}
                                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 ${s.closed ? 'bg-emerald-500/15 text-emerald-600' : 'bg-rose-500/15 text-rose-500'}`}
                                >
                                  {s.closed ? <UserCheck className="w-3.5 h-3.5" /> : <UserX className="w-3.5 h-3.5" />}
                                  {s.closed ? 'Reinstate' : 'Terminate'}
                                </button>
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Modals */}
      {examCodeModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={(e) => { e.preventDefault(); beginExamRequest(examCodeModal.exam.id, examCodeModal.code); }} className={`rounded-3xl border max-w-sm w-full p-6 space-y-4 ${t.card}`}>
            <h3 className={`font-bold text-lg ${t.textMain}`}>Enter Exam Code</h3>
            <p className={`text-xs ${t.textSub}`}>This exam ({examCodeModal.exam.title}) requires a code from your teacher.</p>
            <input autoFocus required type="text" value={examCodeModal.code} onChange={(e) => setExamCodeModal((p) => ({ ...p, code: e.target.value }))} placeholder="Exam code" className={`w-full px-3.5 py-2.5 rounded-xl border text-sm ${t.input}`} />
            <div className="flex gap-2">
              <button type="button" onClick={() => setExamCodeModal(null)} className={`flex-1 py-2 rounded-xl border text-sm font-semibold ${t.ghost}`}>Cancel</button>
              <button type="submit" className="flex-1 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold">Start</button>
            </div>
          </form>
        </div>
      )}

      {submitModalOpen && attempt && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className={`rounded-3xl border max-w-sm w-full p-6 space-y-5 ${t.card}`}>
            <h3 className={`font-bold text-xl ${t.textMain}`}>Submit Exam?</h3>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-emerald-500/10 p-3"><div className="text-lg font-bold text-emerald-600">{answeredCount}</div><div className={`text-[11px] ${t.textSub}`}>Answered</div></div>
              <div className="rounded-xl bg-amber-500/10 p-3"><div className="text-lg font-bold text-amber-500">{flaggedCount}</div><div className={`text-[11px] ${t.textSub}`}>Flagged</div></div>
              <div className={`rounded-xl p-3 ${t.soft}`}><div className={`text-lg font-bold ${t.textMain}`}>{attempt.paper.length - answeredCount}</div><div className={`text-[11px] ${t.textSub}`}>Left</div></div>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => setSubmitModalOpen(false)} className={`flex-1 py-2.5 rounded-xl border text-sm font-semibold ${t.ghost}`}>Keep Reviewing</button>
              <button type="button" onClick={() => handleSubmitAttempt(false)} className="flex-1 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold">Confirm Submit</button>
            </div>
          </div>
        </div>
      )}

      {pwOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleChangeOwnPassword} className={`rounded-3xl border max-w-sm w-full p-6 space-y-4 ${t.card}`}>
            <h3 className={`font-bold text-lg ${t.textMain}`}>Change Password</h3>
            <input required type="password" value={pwForm.old} onChange={(e) => setPwForm((p) => ({ ...p, old: e.target.value }))} placeholder="Current password" className={`w-full px-3.5 py-2 rounded-xl border text-sm ${t.input}`} />
            <input required minLength={6} type="password" value={pwForm.password} onChange={(e) => setPwForm((p) => ({ ...p, password: e.target.value }))} placeholder="New password (min 6 chars)" className={`w-full px-3.5 py-2 rounded-xl border text-sm ${t.input}`} />
            <div className="flex gap-2">
              <button type="button" onClick={() => setPwOpen(false)} className={`flex-1 py-2 rounded-xl border text-sm font-semibold ${t.ghost}`}>Cancel</button>
              <button type="submit" className="flex-1 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold">Update</button>
            </div>
          </form>
        </div>
      )}

      {studentPwModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={async (e) => { e.preventDefault(); await adminCall({ do: 'password', exam: adminData.exam, roll: studentPwModal.roll, password: studentPwModal.password }, 'Updating password...'); setStudentPwModal(null); showToast('Student password reset.', 'success'); }} className={`rounded-3xl border max-w-sm w-full p-6 space-y-4 ${t.card}`}>
            <h3 className={`font-bold text-lg ${t.textMain}`}>Reset Password — {studentPwModal.name}</h3>
            <input required minLength={6} type="password" value={studentPwModal.password} onChange={(e) => setStudentPwModal((p) => ({ ...p, password: e.target.value }))} placeholder="New password (min 6 chars)" className={`w-full px-3.5 py-2 rounded-xl border text-sm ${t.input}`} />
            <div className="flex gap-2">
              <button type="button" onClick={() => setStudentPwModal(null)} className={`flex-1 py-2 rounded-xl border text-sm font-semibold ${t.ghost}`}>Cancel</button>
              <button type="submit" className="flex-1 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold">Save</button>
            </div>
          </form>
        </div>
      )}

      {qModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className={`rounded-3xl border max-w-2xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto ${t.card}`}>
            <div className="flex items-center justify-between">
              <h3 className={`text-lg font-bold ${t.textMain}`}>{editingQId ? 'Edit Question & Answers' : 'Add Questions to Selected Bank'}</h3>
              <button type="button" onClick={() => { setEditingQId(null); setQModalOpen(false); }} className={`p-1.5 rounded-lg ${t.navIdle}`}><X className="w-5 h-5" /></button>
            </div>
            <div className={`grid grid-cols-2 p-1 rounded-xl border ${t.soft}`}>
              <button type="button" onClick={() => setQModalMode('single')} className={`py-2 rounded-lg text-xs font-semibold ${qModalMode === 'single' ? 'bg-indigo-600 text-white' : t.textBody}`}>Single Question</button>
              <button type="button" onClick={() => setQModalMode('bulk')} className={`py-2 rounded-lg text-xs font-semibold ${qModalMode === 'bulk' ? 'bg-indigo-600 text-white' : t.textBody}`}>Bulk Import (* format)</button>
            </div>

            {qModalMode === 'single' ? (
              <form onSubmit={handleAddSingleQ} className="space-y-3">
                <div className="space-y-1">
                  <label className={`text-xs font-semibold ${t.textBody}`}>Question Text</label>
                  <textarea
                    required
                    rows={2}
                    value={singleQ.text}
                    onChange={(e) => setSingleQ((p) => ({ ...p, text: e.target.value }))}
                    placeholder="Question text..."
                    className={`w-full px-3.5 py-2 rounded-xl border text-sm ${t.input}`}
                  />
                </div>
                <div className="space-y-2">
                  <div className={`text-[11px] font-semibold ${t.textSub}`}>
                    Options (check every correct answer — supports single or multiple)
                  </div>
                  {singleQ.options.map((val, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={singleQ.answer.includes(i)}
                        onChange={() =>
                          setSingleQ((p) => {
                            const exists = p.answer.includes(i);
                            const next = exists
                              ? p.answer.length > 1
                                ? p.answer.filter((x) => x !== i)
                                : p.answer
                              : [...p.answer, i].sort((a, b) => a - b);
                            return { ...p, answer: next };
                          })
                        }
                        className="w-4 h-4 rounded text-emerald-600 shrink-0"
                        title={`Mark Option ${getLetter(i)} as correct`}
                      />
                      <span className={`text-xs font-bold w-4 ${t.textSub}`}>{getLetter(i)}</span>
                      <input
                        required={i < 2}
                        type="text"
                        value={val}
                        onChange={(e) =>
                          setSingleQ((p) => {
                            const nextOpts = [...p.options];
                            nextOpts[i] = e.target.value;
                            return { ...p, options: nextOpts };
                          })
                        }
                        placeholder={`Option ${getLetter(i)}`}
                        className={`flex-1 px-3 py-1.5 rounded-xl border text-sm ${t.input}`}
                      />
                      {singleQ.options.length > 2 && (
                        <button
                          type="button"
                          onClick={() =>
                            setSingleQ((p) => {
                              const nextOpts = p.options.filter((_, idx) => idx !== i);
                              const nextAns = p.answer
                                .filter((idx) => idx !== i)
                                .map((idx) => (idx > i ? idx - 1 : idx));
                              return {
                                ...p,
                                options: nextOpts,
                                answer: nextAns.length ? nextAns : [0],
                              };
                            })
                          }
                          className={`p-1.5 rounded-lg ${t.navIdle} hover:text-rose-500`}
                          title="Remove option"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => setSingleQ((p) => ({ ...p, options: [...p.options, ''] }))}
                    className={`px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 ${t.ghost}`}
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Option
                  </button>
                </div>
                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => { setEditingQId(null); setQModalOpen(false); }}
                    className={`flex-1 py-2.5 rounded-xl border text-sm font-semibold ${t.ghost}`}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="flex-1 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold">
                    {editingQId ? 'Update Question' : 'Save Question'}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleBulkAdd} className="space-y-3">
                <label className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer ${t.ghost}`}>
                  <Upload className="w-4 h-4" /> Upload questions.txt
                  <input type="file" accept=".txt" onChange={handleBulkFile} className="hidden" />
                </label>
                <textarea rows={9} value={bulkText} onChange={(e) => setBulkText(e.target.value)} placeholder={`Question text -\nOption A\n*Correct B\n*Correct C`} className={`w-full px-3.5 py-2.5 rounded-xl border text-xs font-mono ${t.input}`} />
                <div className={`text-xs font-semibold ${t.textSub}`}>Detected: <span className="text-indigo-500">{parsedBulk.length}</span> questions</div>
                <button type="submit" disabled={!parsedBulk.length} className={`w-full py-2.5 rounded-xl text-sm font-semibold ${parsedBulk.length ? 'bg-emerald-600 text-white' : 'bg-slate-500/20 text-slate-400'}`}>
                  Import All ({parsedBulk.length}) Questions
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Footer */}
      {view !== 'runner' && (
        <footer className={`border-t mt-auto py-5 px-4 sm:px-6 text-xs ${t.border} ${t.textSub}`}>
          <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
            <span>© 2027 Exam Hall</span>
            <button type="button" onClick={openAdminPanel} className="font-semibold hover:text-indigo-500 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" /> Admin Login
            </button>
          </div>
        </footer>
      )}

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50">
          <div className={`px-4 py-2.5 rounded-xl shadow-lg text-sm font-semibold border ${toast.tone === 'success' ? 'bg-emerald-600 text-white border-emerald-500' : toast.tone === 'warning' ? 'bg-amber-500 text-slate-950 border-amber-400' : 'bg-slate-900 text-white border-slate-700'}`}>
            {toast.message}
          </div>
        </div>
      )}
    </div>
  );
}
