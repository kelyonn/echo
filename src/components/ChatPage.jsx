import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp, ChevronDown, Eye, Film, MapPin, Menu, Paperclip, Pin, Reply, Search, Timer, Volume2, VolumeX, X,
} from 'lucide-react';
import { useDropzone } from 'react-dropzone';
import { useMqtt } from '../context/MqttContext';
import { useToast } from '../context/ToastContext';
import { formatMessage } from '../utils/messageFormatter';
import { getLocation } from '../utils/location';
import { isValidUrl, getUrlPreview } from '../utils/url';
import {
  isSameOneToOneTopic,
  normalizeUsername,
  parseOneToOneTopic,
} from '../utils/topic';
import FileUpload from './FileUpload';
import EmojiPickerButton from './EmojiPickerButton';
import MessageSearch from './MessageSearch';
import UrlPreview from './UrlPreview';
import AddChatFormModal from './Form/AddChatFormModal';
import VoiceRecorder from './VoiceRecorder';
import GifPicker from './GifPicker';

import { chatTheme } from './chat/theme';
import { Avatar, IconBtn } from './chat/primitives';
import MessageItem from './chat/MessageItem';
import Sidebar from './chat/Sidebar';
import ImageGallery from './chat/ImageGallery';
import { EXPIRY_OPTIONS, LS_PREFIX, SLASH_CMDS, formatChatLabel, lsLoad, lsSave, playNotificationSound, safeParse } from '../utils/chat';

export default function ChatPage({ username = 'me', dark = false, onToggleDark, onSignOut }) {
  const { client, status } = useMqtt();
  const { showToast } = useToast();

  // ── Core state ─────────────────────────────────────────────────────────────
  const [chats, setChats]               = useState([]);
  const [activeTabIndex, setActiveTabIndex] = useState(0);
  const [isAddChatOpen, setIsAddChatOpen]   = useState(false);
  const [sidebarOpen, setSidebarOpen]       = useState(() => window.innerWidth >= 768);
  const [isMobile, setIsMobile]             = useState(() => window.innerWidth < 768);

  const [messagesByTopic, setMessagesByTopic] = useState({ chat: [] });
  const [input, setInput]         = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [urlPreview, setUrlPreview]     = useState(null);
  const [isFileOpen, setIsFileOpen]     = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  // reactions: { [msgId]: { [emoji]: string[] } }  where string[] = usernames
  const [reactions, setReactions]       = useState({});

  // ── New state ──────────────────────────────────────────────────────────────
  const [, setIsAtBottom]             = useState(true); // value unused; the ref drives scrolling, the setter forces a re-render
  const [unseenCount, setUnseenCount] = useState(0);
  const [typingUsers, setTypingUsers] = useState({}); // { topic: Set<string> }

  // ── Phase 2 state ──────────────────────────────────────────────────────────
  const [replyTo, setReplyTo]             = useState(null); // { id, sender, content, type }
  const [editingId, setEditingId]         = useState(null);
  const [editingText, setEditingText]     = useState('');
  const [pinnedByTopic, setPinnedByTopic] = useState(() => {
    try { return JSON.parse(localStorage.getItem('echo_pins') || '{}'); }
    catch { return {}; }
  });
  const [hoveredMsgId, setHoveredMsgId]   = useState(null);
  const [mentionActive, setMentionActive] = useState(false);
  const [mentionQuery, setMentionQuery]   = useState('');
  const [lastReceivedByTopic, setLastReceivedByTopic] = useState({});

  // ── Phase 4 state ──────────────────────────────────────────────────────────
  const [galleryState, setGalleryState] = useState(null); // { images: [...msgs], index: n }
  const [isGifOpen, setIsGifOpen]       = useState(false);

  // ── Phase 5 state ──────────────────────────────────────────────────────────
  const [expiryIndex, setExpiryIndex]   = useState(0); // index into EXPIRY_OPTIONS
  const [viewOnce, setViewOnce]         = useState(false); // for current attachment
  const [seenViewOnce, setSeenViewOnce] = useState({}); // { [msgId]: true }

  // ── Security state ─────────────────────────────────────────────────────────
  const [mutedTopics, setMutedTopics] = useState(() => {
    try { return new Set(JSON.parse(localStorage.getItem('echo_muted') || '[]')); }
    catch { return new Set(); }
  });

  // ── Refs ───────────────────────────────────────────────────────────────────
  const messagesEndRef        = useRef(null);
  const messagesContainerRef  = useRef(null);
  const tabsRef               = useRef([]);
  const isAtBottomRef         = useRef(true);
  const prevMsgCountRef       = useRef(0);
  const typingTimersRef       = useRef({});
  const typingThrottleRef     = useRef(0);
  const titleFlashRef         = useRef(null);
  const originalTitleRef      = useRef(document.title);
  // Presence: track who's online and debounce rapid left/rejoin (e.g. page refresh)
  const onlineUsersRef        = useRef(new Set());
  const presenceDebounceRef   = useRef({});

  // ── Tabs ───────────────────────────────────────────────────────────────────
  const tabs = useMemo(
    () => [
      { label: 'General', topic: 'chat' },
      ...chats.map((chat) => ({
        label: formatChatLabel(chat.name, username),
        topic: chat.name,
      })),
    ],
    [chats, username]
  );

  useEffect(() => { tabsRef.current = tabs; }, [tabs]);

  const activeTab      = tabs[activeTabIndex] || tabs[0];
  const currentMessages = messagesByTopic[activeTab?.topic] || [];

  // ── localStorage: load on mount ────────────────────────────────────────────
  useEffect(() => {
    const loaded = {};
    const now = Date.now();
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(LS_PREFIX)) continue;
      const topic = key.slice(LS_PREFIX.length);
      const msgs  = lsLoad(topic);
      if (!msgs?.length) continue;
      // Filter already-expired messages
      loaded[topic] = msgs.filter(m => !m.expiresAt || new Date(m.expiresAt).getTime() > now);
    }
    if (Object.keys(loaded).length === 0) return;
    setMessagesByTopic(prev => ({ ...prev, ...loaded }));
    // Schedule deletion for messages that expire in the future
    Object.values(loaded).flat().forEach(m => {
      if (!m.expiresAt) return;
      const msLeft = new Date(m.expiresAt).getTime() - Date.now();
      if (msLeft > 0) {
        setTimeout(() => {
          setMessagesByTopic(prev => {
            const updated = {};
            Object.entries(prev).forEach(([t, msgs]) => {
              updated[t] = msgs.filter(msg => msg.id !== m.id);
            });
            return updated;
          });
        }, msLeft);
      }
    });
    const restoredTopics = Object.keys(loaded).filter(t => t !== 'chat');
    if (restoredTopics.length > 0) {
      setChats(prev => {
        const existing = new Set(prev.map(c => c.name));
        const toAdd = restoredTopics.filter(t => !existing.has(t));
        return [...prev, ...toAdd.map(t => ({ name: t }))];
      });
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── localStorage: save on change ──────────────────────────────────────────
  useEffect(() => {
    Object.entries(messagesByTopic).forEach(([topic, msgs]) => {
      if (msgs.length > 0) lsSave(topic, msgs);
    });
  }, [messagesByTopic]);

  // ── Mobile resize ─────────────────────────────────────────────────────────
  useEffect(() => {
    const onResize = () => {
      const mobile = window.innerWidth < 768;
      setIsMobile(mobile);
      if (mobile) setSidebarOpen(false);
      else setSidebarOpen(true);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // ── Keyboard shortcuts ────────────────────────────────────────────────────
  useEffect(() => {
    const onKey = (e) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key === 'k') {
        e.preventDefault();
        setIsSearchOpen(true);
        return;
      }
      if (e.key === 'Escape') {
        if (isSearchOpen)  { setIsSearchOpen(false);  return; }
        if (isFileOpen)    { setIsFileOpen(false);     return; }
        if (isAddChatOpen) { setIsAddChatOpen(false);  return; }
        if (isMobile && sidebarOpen) { setSidebarOpen(false); return; }
      }
      if (mod && e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveTabIndex(prev => Math.max(0, prev - 1));
      }
      if (mod && e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveTabIndex(prev => Math.min(tabsRef.current.length - 1, prev + 1));
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isSearchOpen, isFileOpen, isAddChatOpen, isMobile, sidebarOpen]);

  // ── Auto-scroll: reset on tab change ─────────────────────────────────────
  useEffect(() => {
    isAtBottomRef.current = true;
    setIsAtBottom(true);
    setUnseenCount(0);
    prevMsgCountRef.current = 0;
    requestAnimationFrame(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'instant' });
    });
  }, [activeTabIndex]);

  // ── Auto-scroll: handle new messages ─────────────────────────────────────
  useEffect(() => {
    const prev = prevMsgCountRef.current;
    const curr = currentMessages.length;
    if (curr > prev && curr > 0) {
      if (isAtBottomRef.current) {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      } else {
        setUnseenCount(c => c + (curr - prev));
      }
      prevMsgCountRef.current = curr;
    }
  }, [currentMessages.length]); // intentionally excludes isAtBottom — use ref instead

  // Notification permission is requested via the sidebar button (user gesture required)

  // ── Clear tab-title flash when tab regains focus ──────────────────────────
  useEffect(() => {
    const onVisible = () => {
      if (!document.hidden && titleFlashRef.current) {
        clearInterval(titleFlashRef.current);
        titleFlashRef.current = null;
        document.title = originalTitleRef.current;
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);

  // ── Subscribe to typing channel for general room ──────────────────────────
  useEffect(() => {
    if (!client) return;
    try { client.subscribe('chat/__typing'); } catch { /* not connected yet; resubscribed on connect */ }
  }, [client]);


  // ── Persist muted topics ──────────────────────────────────────────────────
  useEffect(() => {
    try { localStorage.setItem('echo_muted', JSON.stringify([...mutedTopics])); } catch { /* storage full or blocked: keep in memory */ }
  }, [mutedTopics]);

  // ── MQTT message handler ──────────────────────────────────────────────────
  const handleMessage = useCallback(
    async (topic, message) => {
      // ── Presence events (join / leave) ──────────────────────────────────────
      if (topic.startsWith('users/') && topic.endsWith('/status')) {
        try {
          const { online, user, ts } = JSON.parse(message.toString());
          if (!user || user === username) return;

          const makePresenceMsg = (text) => ({
            id:        `sys_${Date.now()}_${Math.random().toString(16).slice(2)}`,
            type:      'system',
            content:   text,
            sender:    'system',
            timestamp: new Date().toISOString(),
          });

          if (online) {
            // Cancel any pending "left" timer for this user (they're back — page refresh)
            if (presenceDebounceRef.current[user]) {
              clearTimeout(presenceDebounceRef.current[user]);
              delete presenceDebounceRef.current[user];
              // They bounced right back — don't show either message
              onlineUsersRef.current.add(user);
              return;
            }
            // Only show "joined" if the message is fresh (not a stale retained message)
            const isFresh = ts && (Date.now() - ts < 15000);
            if (isFresh && !onlineUsersRef.current.has(user)) {
              setMessagesByTopic(prev => ({
                ...prev,
                chat: [...(prev.chat || []), makePresenceMsg(`${user} joined`)],
              }));
            }
            onlineUsersRef.current.add(user);
          } else {
            // Delay "left" by 4 s — absorbs page-refresh bounces
            if (onlineUsersRef.current.has(user)) {
              onlineUsersRef.current.delete(user);
              if (presenceDebounceRef.current[user]) clearTimeout(presenceDebounceRef.current[user]);
              presenceDebounceRef.current[user] = setTimeout(() => {
                delete presenceDebounceRef.current[user];
                setMessagesByTopic(prev => ({
                  ...prev,
                  chat: [...(prev.chat || []), makePresenceMsg(`${user} left`)],
                }));
              }, 4000);
            }
          }
        } catch { /* malformed control message: ignore */ }
        return;
      }

      // Typing indicator events
      if (topic.endsWith('/__typing')) {
        const chatTopic = topic.slice(0, topic.length - '/__typing'.length);
        try {
          const { user } = JSON.parse(message.toString());
          if (!user || user === username) return;
          const key = `${chatTopic}/${user}`;
          if (typingTimersRef.current[key]) clearTimeout(typingTimersRef.current[key]);
          setTypingUsers(prev => {
            const s = new Set(prev[chatTopic] || []);
            s.add(user);
            return { ...prev, [chatTopic]: s };
          });
          typingTimersRef.current[key] = setTimeout(() => {
            setTypingUsers(prev => {
              const s = new Set(prev[chatTopic] || []);
              s.delete(user);
              return { ...prev, [chatTopic]: s };
            });
          }, 3000);
        } catch { /* malformed control message: ignore */ }
        return;
      }


      // One-to-one messages
      const normalizedMe = normalizeUsername(username);
      const parsed = parseOneToOneTopic(topic);
      if (parsed) {
        const participants = [
          normalizeUsername(parsed.userA),
          normalizeUsername(parsed.userB),
        ];
        if (participants.includes(normalizedMe)) {
          const normalizedTopic = parsed.normalized;
          // Subscribe BEFORE updating state — broker handles duplicate subscribes fine
          try { client.subscribe(normalizedTopic, { qos: 1 }); } catch { /* offline: subscribed again on reconnect */ }
          setChats((prev) => {
            if (prev.some((c) => c.name === normalizedTopic)) return prev;
            return [...prev, { name: normalizedTopic }];
          });
          const parsedMsg = safeParse(message.toString());
          setMessagesByTopic((prev) => ({
            ...prev,
            [normalizedTopic]: [...(prev[normalizedTopic] || []), parsedMsg],
          }));
          return;
        }
      }

      // General room messages
      const currentTabs = tabsRef.current;
      let targetTopic = null;
      for (const tab of currentTabs) {
        if (topic === tab.topic || isSameOneToOneTopic(topic, tab.topic)) {
          targetTopic = tab.topic;
          break;
        }
      }
      if (!targetTopic) return;

      const parsedMsg = safeParse(message.toString());

      // Handle control messages
      if (parsedMsg.type === 'delete') {
        setMessagesByTopic(prev => ({
          ...prev,
          [targetTopic]: (prev[targetTopic] || []).filter(m => m.id !== parsedMsg.targetId),
        }));
        return;
      }
      if (parsedMsg.type === 'edit') {
        setMessagesByTopic(prev => ({
          ...prev,
          [targetTopic]: (prev[targetTopic] || []).map(m =>
            m.id === parsedMsg.targetId ? { ...m, content: parsedMsg.content, edited: true } : m
          ),
        }));
        return;
      }
      // Pillar 4: broadcast reactions
      if (parsedMsg.type === 'reaction') {
        const { targetId, emoji, action, sender: reactSender } = parsedMsg;
        if (!targetId || !emoji || !reactSender) return;
        setReactions(prev => {
          const msgReactions = prev[targetId] || {};
          const users = msgReactions[emoji] || [];
          let nextUsers;
          if (action === 'add') {
            nextUsers = users.includes(reactSender) ? users : [...users, reactSender];
          } else {
            nextUsers = users.filter(u => u !== reactSender);
          }
          const nextMsg = nextUsers.length > 0
            ? { ...msgReactions, [emoji]: nextUsers }
            : (({ [emoji]: _, ...rest }) => rest)(msgReactions);
          return { ...prev, [targetId]: nextMsg };
        });
        return;
      }
      // Pillar 4: broadcast pins
      if (parsedMsg.type === 'pin') {
        const { targetTopic: pinTopic, msgId, action: pinAction } = parsedMsg;
        const effectiveTopic = pinTopic || targetTopic;
        setPinnedByTopic(prev => {
          if (pinAction === 'unpin') {
            const { [effectiveTopic]: _, ...rest } = prev;
            return rest;
          }
          return { ...prev, [effectiveTopic]: msgId };
        });
        return;
      }

      // Drop already-expired messages
      if (parsedMsg.expiresAt && new Date(parsedMsg.expiresAt).getTime() <= Date.now()) return;


      setMessagesByTopic((prev) => ({
        ...prev,
        [targetTopic]: [...(prev[targetTopic] || []), parsedMsg],
      }));

      // Schedule auto-deletion for disappearing messages
      if (parsedMsg.expiresAt) {
        const msLeft = new Date(parsedMsg.expiresAt).getTime() - Date.now();
        if (msLeft > 0) {
          setTimeout(() => {
            setMessagesByTopic(prev => ({
              ...prev,
              [targetTopic]: (prev[targetTopic] || []).filter(m => m.id !== parsedMsg.id),
            }));
          }, msLeft);
        }
      }

      // Track last received timestamp for read receipts
      if (parsedMsg.sender !== username && parsedMsg.sender !== 'system') {
        setLastReceivedByTopic(prev => ({
          ...prev,
          [targetTopic]: parsedMsg.timestamp || new Date().toISOString(),
        }));
      }

      // Notify when message is from someone else and topic is not muted
      if (parsedMsg.sender !== username && parsedMsg.sender !== 'system') {
        if (!mutedTopics.has(targetTopic)) {
          const isBackground = document.hidden || targetTopic !== tabsRef.current[activeTabIndex]?.topic;
          // Only play sound when tab is hidden or message is in a different chat
          if (isBackground) playNotificationSound();
          if (document.hidden) {
            if (Notification.permission === 'granted') {
              const chatLabel = targetTopic === 'chat'
                ? '#general'
                : formatChatLabel(targetTopic, username);
              const n = new Notification(`${parsedMsg.sender} in ${chatLabel}`, {
                body: parsedMsg.type === 'text'
                  ? (parsedMsg.content || '').substring(0, 100)
                  : `Sent a ${parsedMsg.type}`,
                tag:  `echo_${targetTopic}`,
                icon: '/icon-192.png',
                badge: '/icon-192.png',
              });
              n.onclick = () => { window.focus(); n.close(); };
            }
            if (!titleFlashRef.current) {
              let tog = false;
              const orig = originalTitleRef.current;
              titleFlashRef.current = setInterval(() => {
                document.title = tog ? orig : `New message — ${parsedMsg.sender}`;
                tog = !tog;
              }, 1000);
            }
          }
        }
      }
    },
    [client, username, mutedTopics, showToast]
  );

  useEffect(() => {
    if (!client) return;
    client.on('message', handleMessage);
    return () => client.off('message', handleMessage);
  }, [client, handleMessage]);

  // ── Scroll handler ────────────────────────────────────────────────────────
  const handleScroll = useCallback(() => {
    const el = messagesContainerRef.current;
    if (!el) return;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    isAtBottomRef.current = atBottom;
    setIsAtBottom(atBottom);
    if (atBottom) setUnseenCount(0);
  }, []);

  const scrollToBottom = useCallback(() => {
    isAtBottomRef.current = true;
    setIsAtBottom(true);
    setUnseenCount(0);
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  const scrollToMessage = useCallback((id) => {
    const el = document.getElementById(`message-${id}`);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.style.transition = 'background-color 0.2s ease';
    el.style.backgroundColor = 'rgba(255,255,100,0.22)';
    setTimeout(() => { el.style.backgroundColor = ''; el.style.transition = ''; }, 2200);
  }, []);

  // ── Persist pinned messages ───────────────────────────────────────────────
  useEffect(() => {
    try { localStorage.setItem('echo_pins', JSON.stringify(pinnedByTopic)); }
    catch { /* storage full or blocked: keep in memory */ }
  }, [pinnedByTopic]);

  // ── Drag-anywhere file drop ───────────────────────────────────────────────
  const { getRootProps: getDragRootProps, getInputProps: getDragInputProps, isDragActive } = useDropzone({
    onDrop: (files) => {
      if (files[0]) {
        handleFileSelect(files[0]);
        showToast({ title: 'File attached', description: files[0].name, status: 'success', duration: 2000 });
      }
    },
    onDropRejected: () => showToast({ title: 'File rejected', description: 'Max 10 MB. Images, PDF, docs, and text only.', status: 'warning', duration: 3000 }),
    noClick: true,
    noKeyboard: true,
    multiple: false,
    maxSize: 10 * 1024 * 1024,
    accept: {
      'image/*': ['.png', '.jpg', '.jpeg', '.gif'],
      'application/pdf': ['.pdf'],
      'application/msword': ['.doc'],
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
      'application/vnd.ms-excel': ['.xls'],
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
      'text/plain': ['.txt'],
    },
  });

  // ── Input handlers ────────────────────────────────────────────────────────
  const handleInputChange = (e) => {
    const text = e.target.value;
    setInput(text);
    const url = text.split(' ').find((w) => isValidUrl(w));
    if (url) {
      getUrlPreview(url).then((preview) => { if (preview) setUrlPreview(preview); });
    } else {
      setUrlPreview(null);
    }
    // @mention detection
    const atMatch = text.match(/@(\w*)$/);
    if (atMatch) {
      setMentionActive(true);
      setMentionQuery(atMatch[1].toLowerCase());
    } else {
      setMentionActive(false);
      setMentionQuery('');
    }
    // Throttled typing indicator (max once per second)
    if (client && activeTab && text.trim()) {
      const now = Date.now();
      if (now - typingThrottleRef.current > 1000) {
        typingThrottleRef.current = now;
        try {
          client.publish(
            `${activeTab.topic}/__typing`,
            JSON.stringify({ user: username })
          );
        } catch { /* best effort: publish fails while offline */ }
      }
    }
  };

  const send = async () => {
    if (!input.trim() && !selectedFile) return;
    if (!client || !activeTab) return;

    // ── Slash commands ──────────────────────────────────────────────────────
    const trimmed = input.trim();
    if (trimmed.startsWith('/')) {
      const [rawCmd, ...args] = trimmed.slice(1).split(' ');
      const cmd = rawCmd.toLowerCase();
      switch (cmd) {
        case 'me':
          if (args.length > 0) {
            client.publish(activeTab.topic, JSON.stringify(
              formatMessage('text', `_${username} ${args.join(' ')}_`, username)
            ));
          }
          setInput('');
          return;
        case 'shrug':
          client.publish(activeTab.topic, JSON.stringify(
            formatMessage('text', '¯\\_(ツ)_/¯', username)
          ));
          setInput('');
          return;
        case 'clear':
          setMessagesByTopic(prev => ({ ...prev, [activeTab.topic]: [] }));
          localStorage.removeItem(LS_PREFIX + activeTab.topic);
          setInput('');
          showToast({ title: 'History cleared', status: 'info', duration: 2000 });
          return;
        case 'help':
          showToast({
            title: 'Slash commands',
            description: '/me <action>  ·  /shrug  ·  /clear  ·  /help',
            status: 'info',
            duration: 5000,
          });
          setInput('');
          return;
        default:
          showToast({ title: `Unknown command: /${cmd}`, description: 'Type /help for a list.', status: 'warning', duration: 2500 });
          return;
      }
    }

    const expiryMs = EXPIRY_OPTIONS[expiryIndex].ms;
    const expiresAt = expiryMs > 0
      ? new Date(Date.now() + expiryMs).toISOString()
      : undefined;

    let messageData;
    if (selectedFile) {
      messageData = formatMessage('file', selectedFile.content, username, null, {
        fileName: selectedFile.name,
        fileType: selectedFile.type,
        fileSize: selectedFile.size,
        ...(replyTo   ? { replyTo }         : {}),
        ...(viewOnce  ? { viewOnce: true }   : {}),
        ...(expiresAt ? { expiresAt }        : {}),
      });
      setSelectedFile(null);
      setViewOnce(false);
    } else if (urlPreview) {
      messageData = formatMessage('url', input.trim(), username, null, {
        ...urlPreview,
        ...(expiresAt ? { expiresAt } : {}),
      });
      setUrlPreview(null);
    } else {
      messageData = formatMessage('text', input.trim(), username, null, {
        ...(replyTo   ? { replyTo }   : {}),
        ...(expiresAt ? { expiresAt } : {}),
      });
    }

    // Schedule self-deletion for own disappearing messages
    if (expiresAt && messageData.id) {
      const msLeft = new Date(expiresAt).getTime() - Date.now();
      setTimeout(() => {
        setMessagesByTopic(prev => ({
          ...prev,
          [activeTab.topic]: (prev[activeTab.topic] || []).filter(m => m.id !== messageData.id),
        }));
      }, msLeft);
    }

    client.publish(activeTab.topic, JSON.stringify(messageData));
    setInput('');
    setReplyTo(null);
    // Always scroll to bottom after sending
    isAtBottomRef.current = true;
    setIsAtBottom(true);
    setUnseenCount(0);
    requestAnimationFrame(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }));
  };

  const handleFileSelect = (file) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      setSelectedFile({ name: file.name, type: file.type, size: file.size, content: e.target.result });
    };
    reader.readAsDataURL(file);
  };

  const handleLocationShare = async () => {
    try {
      const location = await getLocation();
      client.publish(activeTab.topic, JSON.stringify(formatMessage('location', location, username)));
      showToast({ title: 'Location shared', description: 'Your location has been shared.', status: 'success', duration: 3000 });
    } catch {
      showToast({ title: 'Location error', description: 'Could not get location. Enable location services.', status: 'error', duration: 3000 });
    }
  };

  const handleDisconnectChat = (topic) => {
    const tabIdx = tabs.findIndex(t => t.topic === topic);
    try { client.unsubscribe(topic); } catch { /* already disconnected */ }
    // Clear messages from state and localStorage so the chat doesn't resurrect on reload
    setMessagesByTopic(prev => {
      const { [topic]: _, ...rest } = prev;
      return rest;
    });
    localStorage.removeItem(LS_PREFIX + topic);
    setChats((prev) => prev.filter((c) => c.name !== topic));
    // Adjust active index: if removing active tab or one before it, step back
    setActiveTabIndex(prev => (prev >= tabIdx && prev > 0 ? prev - 1 : prev));
  };

  const handleReactionAdd = (messageId, emoji) => {
    // Update local state
    setReactions(prev => {
      const msg   = prev[messageId] || {};
      const users = msg[emoji] || [];
      if (users.includes(username)) return prev;
      return { ...prev, [messageId]: { ...msg, [emoji]: [...users, username] } };
    });
    // Pillar 4: broadcast over MQTT
    if (client && activeTab) {
      client.publish(activeTab.topic, JSON.stringify({
        id: `react_${Date.now()}`,
        type: 'reaction',
        targetId: messageId,
        emoji,
        action: 'add',
        sender: username,
        timestamp: new Date().toISOString(),
      }));
    }
  };

  const handleReactionRemove = (messageId, emoji) => {
    // Update local state
    setReactions(prev => {
      const msg   = prev[messageId] || {};
      const users = (msg[emoji] || []).filter(u => u !== username);
      const nextMsg = users.length > 0
        ? { ...msg, [emoji]: users }
        : (({ [emoji]: _, ...rest }) => rest)(msg);
      return { ...prev, [messageId]: nextMsg };
    });
    // Pillar 4: broadcast over MQTT
    if (client && activeTab) {
      client.publish(activeTab.topic, JSON.stringify({
        id: `react_${Date.now()}`,
        type: 'reaction',
        targetId: messageId,
        emoji,
        action: 'remove',
        sender: username,
        timestamp: new Date().toISOString(),
      }));
    }
  };

  const handleSearchResultClick = (message) => {
    setIsSearchOpen(false);
    scrollToMessage(message.id);
  };

  // ── Phase 2 handlers ───────────────────────────────────────────────────────

  const handleEdit = (msgId) => {
    const msg = currentMessages.find(m => m.id === msgId);
    if (!msg) return;
    setEditingId(msgId);
    setEditingText(msg.content || '');
  };

  const submitEdit = (msgId) => {
    if (!editingText.trim() || !client || !activeTab) return;
    client.publish(activeTab.topic, JSON.stringify({
      id: `edit_${Date.now()}`,
      type: 'edit',
      targetId: msgId,
      content: editingText.trim(),
      sender: username,
      timestamp: new Date().toISOString(),
    }));
    setEditingId(null);
    setEditingText('');
  };

  const handleDelete = (msgId) => {
    if (!client || !activeTab) return;
    client.publish(activeTab.topic, JSON.stringify({
      id: `del_${Date.now()}`,
      type: 'delete',
      targetId: msgId,
      sender: username,
      timestamp: new Date().toISOString(),
    }));
  };

  const handlePin = (msgId) => {
    const topic = activeTab?.topic;
    if (!topic) return;
    const currentlyPinned = pinnedByTopic[topic] === msgId;
    // Update local state
    setPinnedByTopic(prev => {
      if (currentlyPinned) {
        const { [topic]: _, ...rest } = prev;
        return rest;
      }
      return { ...prev, [topic]: msgId };
    });
    // Pillar 4: broadcast pin event
    if (client) {
      client.publish(topic, JSON.stringify({
        id: `pin_${Date.now()}`,
        type: 'pin',
        targetTopic: topic,
        msgId: currentlyPinned ? null : msgId,
        action: currentlyPinned ? 'unpin' : 'pin',
        sender: username,
        timestamp: new Date().toISOString(),
      }));
    }
  };

  const insertMention = (user) => {
    setInput(prev => prev.replace(/@(\w*)$/, `@${user} `));
    setMentionActive(false);
    setMentionQuery('');
  };

  const handleGifSelect = (gif) => {
    if (!client || !activeTab) return;
    setIsGifOpen(false);
    client.publish(activeTab.topic, JSON.stringify({
      id: crypto.randomUUID(),
      type: 'gif',
      content: gif.title,
      gifUrl: gif.url,
      sender: username,
      timestamp: new Date().toISOString(),
    }));
    isAtBottomRef.current = true;
    setIsAtBottom(true);
    requestAnimationFrame(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }));
  };

  // ── Theme tokens ────────────────────────────────────────────────────────────
  const { bg, glassPanel, glassSurface, textPrimary, textSecondary, textTertiary, dividerColor, myBubble, otherBubble } = chatTheme(dark);

  const canSend = !!(input.trim() || selectedFile);

  // ── Connection status ──────────────────────────────────────────────────────
  const statusColor = status === 'connected' ? '#10b981'
    : status === 'connecting'  ? '#f59e0b'
    : '#ef4444';

  // ── Typing users for active tab ────────────────────────────────────────────
  const activeTypers = Array.from(typingUsers[activeTab?.topic] || []);

  // ── Phase 2 computed ───────────────────────────────────────────────────────
  const knownUsers = useMemo(() => {
    const s = new Set();
    currentMessages.forEach(m => {
      if (m.sender && m.sender !== 'system' && m.sender !== username) s.add(m.sender);
    });
    return Array.from(s);
  }, [currentMessages, username]);

  const mentionSuggestions = mentionActive
    ? knownUsers.filter(u => u.toLowerCase().startsWith(mentionQuery))
    : [];

  const pinnedMsgId = pinnedByTopic[activeTab?.topic] || null;
  const pinnedMsg   = pinnedMsgId ? currentMessages.find(m => m.id === pinnedMsgId) : null;

  // ── Phase 4 computed — image list for gallery ──────────────────────────────
  const imageMessages = useMemo(
    () => currentMessages.filter(m => m.type === 'file' && m.fileType?.startsWith('image/') && m.content),
    [currentMessages]
  );


  const openGallery = useCallback((file) => {
    const idx = imageMessages.findIndex(m => m.content === file.content);
    setGalleryState({ images: imageMessages, index: Math.max(0, idx) });
  }, [imageMessages]);

  // ── Message renderer ────────────────────────────────────────────────────────
  const renderMessage = (msg, index) => {
    const key = msg.id || index;
    return (
      <MessageItem
        key={key}
        itemKey={key}
        msg={msg}
        prevMsg={currentMessages[index - 1]}
        username={username}
        dark={dark}
        isMobile={isMobile}
        dividerColor={dividerColor}
        textTertiary={textTertiary}
        myBubble={myBubble}
        otherBubble={otherBubble}
        hovered={hoveredMsgId === key}
        onHover={setHoveredMsgId}
        isEditing={editingId === msg.id}
        editingText={editingText}
        setEditingText={setEditingText}
        onCancelEdit={() => { setEditingId(null); setEditingText(''); }}
        submitEdit={submitEdit}
        isPinned={pinnedMsgId === msg.id}
        seen={!!seenViewOnce[msg.id]}
        onSeen={(id) => setSeenViewOnce(prev => ({ ...prev, [id]: true }))}
        lastReceived={lastReceivedByTopic[activeTab?.topic]}
        reactions={reactions[msg.id]}
        setReplyTo={setReplyTo}
        handleEdit={handleEdit}
        handlePin={handlePin}
        handleDelete={handleDelete}
        scrollToMessage={scrollToMessage}
        openGallery={openGallery}
        handleReactionAdd={handleReactionAdd}
        handleReactionRemove={handleReactionRemove}
      />
    );
  };

  // ── Slash command hint menu ────────────────────────────────────────────────
  const slashWord = input.startsWith('/') ? input.slice(1).split(' ')[0].toLowerCase() : '';
  const slashMatches = input.startsWith('/') && !input.slice(1).includes(' ')
    ? SLASH_CMDS.filter(c => c.cmd.startsWith(slashWord))
    : [];


  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div
      style={{
        position: 'fixed', inset: 0,
        display: 'flex',
        fontFamily: "'DM Sans', sans-serif",
        background: bg, color: textPrimary,
        overflow: 'hidden',
        transition: 'background 0.5s ease',
      }}
    >
      {/* Background orbs */}
      <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden', zIndex: 0 }}>
        {dark ? (
          <>
            <div style={{ position: 'absolute', width: 560, height: 560, borderRadius: '50%', background: 'radial-gradient(circle, #0f2050 0%, transparent 70%)', top: -140, left: -120, filter: 'blur(80px)', opacity: 0.55 }} />
            <div style={{ position: 'absolute', width: 440, height: 440, borderRadius: '50%', background: 'radial-gradient(circle, #072a1c 0%, transparent 70%)', bottom: -100, right: -100, filter: 'blur(80px)', opacity: 0.55 }} />
          </>
        ) : (
          <>
            <div style={{ position: 'absolute', width: 640, height: 640, borderRadius: '50%', background: 'radial-gradient(circle, #b8d4f0 0%, transparent 70%)', top: -160, left: -130, filter: 'blur(80px)', opacity: 0.55 }} />
            <div style={{ position: 'absolute', width: 480, height: 480, borderRadius: '50%', background: 'radial-gradient(circle, #c4e8d4 0%, transparent 70%)', bottom: -110, right: -90, filter: 'blur(80px)', opacity: 0.55 }} />
          </>
        )}
      </div>

      {/* Modals */}
      <AddChatFormModal
        isOpen={isAddChatOpen}
        onClose={() => setIsAddChatOpen(false)}
        setChats={setChats}
        client={client}
        chats={chats}
        username={username}
        dark={dark}
      />

      {/* ── Mobile sidebar overlay backdrop ────────────────────────────── */}
      {isMobile && sidebarOpen && (
        <div
          style={{
            position: 'fixed', inset: 0, zIndex: 19,
            background: 'rgba(0,0,0,0.45)',
            backdropFilter: 'blur(2px)',
            WebkitBackdropFilter: 'blur(2px)',
          }}
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* ── Sidebar ─────────────────────────────────────────────────────── */}
      {sidebarOpen && (
        <aside
          style={{
            width: 248, flexShrink: 0,
            ...glassPanel,
            backdropFilter: 'blur(32px) saturate(200%)',
            WebkitBackdropFilter: 'blur(32px) saturate(200%)',
            borderLeft: 'none', borderTop: 'none', borderBottom: 'none',
            borderRight: glassPanel.border,
            display: 'flex', flexDirection: 'column',
            zIndex: isMobile ? 20 : 10,
            // On mobile, sidebar slides over main content
            ...(isMobile ? {
              position: 'fixed', inset: '0 auto 0 0',
              paddingTop: 'env(safe-area-inset-top)',
            } : {
              position: 'relative',
            }),
          }}
        >
          <Sidebar
            username={username}
            status={status}
            statusColor={statusColor}
            dark={dark}
            onToggleDark={onToggleDark}
            onSignOut={onSignOut}
            tabs={tabs}
            activeTabIndex={activeTabIndex}
            onSelectChat={(index) => { setActiveTabIndex(index); if (isMobile) setSidebarOpen(false); }}
            onNewChat={() => setIsAddChatOpen(true)}
            onLeaveChat={handleDisconnectChat}
            dividerColor={dividerColor}
            textPrimary={textPrimary}
            textSecondary={textSecondary}
            textTertiary={textTertiary}
          />
        </aside>
      )}

      {/* ── Main area ───────────────────────────────────────────────────── */}
      <main style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, position: 'relative', zIndex: 1 }}>

        {/* Header */}
        <header
          style={{
            ...glassSurface,
            backdropFilter: 'blur(32px) saturate(200%)',
            WebkitBackdropFilter: 'blur(32px) saturate(200%)',
            borderLeft: 'none', borderRight: 'none', borderTop: 'none',
            borderBottom: glassSurface.border,
            padding: isMobile ? '10px 12px' : '12px 20px',
            display: 'flex', alignItems: 'center', gap: 12,
            zIndex: 5, flexShrink: 0,
          }}
        >
          <IconBtn dark={dark} title={sidebarOpen ? 'Close sidebar' : 'Open sidebar'} onClick={() => setSidebarOpen(!sidebarOpen)}>
            <Menu size={16} />
          </IconBtn>

          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, overflow: 'hidden' }}>
              <span style={{ fontSize: 14, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {activeTab?.topic === 'chat' ? '#general' : activeTab?.label}
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginTop: 1 }}>
              <div style={{ width: 6, height: 6, borderRadius: '50%', background: statusColor, flexShrink: 0 }} />
              <span style={{ fontSize: 11, color: textTertiary }}>
                {status === 'connected'
                  ? activeTab?.topic === 'chat' ? 'General room' : `Direct message with ${activeTab?.label}`
                  : status}
              </span>
            </div>
          </div>

          {/* Mute toggle for current chat */}
          <IconBtn
            dark={dark}
            title={mutedTopics.has(activeTab?.topic) ? 'Unmute notifications' : 'Mute notifications'}
            active={mutedTopics.has(activeTab?.topic)}
            onClick={() => {
              const topic = activeTab?.topic;
              if (!topic) return;
              setMutedTopics(prev => {
                const next = new Set(prev);
                if (next.has(topic)) next.delete(topic);
                else next.add(topic);
                return next;
              });
            }}
          >
            {mutedTopics.has(activeTab?.topic) ? <VolumeX size={15} /> : <Volume2 size={15} />}
          </IconBtn>
          <IconBtn dark={dark} title="Search messages (⌘K)" onClick={() => setIsSearchOpen(true)}>
            <Search size={15} />
          </IconBtn>
        </header>

        {/* Pinned message banner */}
        {pinnedMsg && (
          <div
            role="button"
            tabIndex={0}
            onClick={() => scrollToMessage(pinnedMsgId)}
            onKeyDown={e => e.key === 'Enter' && scrollToMessage(pinnedMsgId)}
            style={{
              ...glassSurface,
              borderLeft: 'none', borderRight: 'none', borderTop: 'none',
              borderBottom: glassSurface.border,
              padding: '7px 20px',
              display: 'flex', alignItems: 'center', gap: 10,
              flexShrink: 0, zIndex: 4, cursor: 'pointer',
            }}
          >
            <Pin size={12} style={{ color: dark ? '#60a5fa' : '#1e4aaa', flexShrink: 0 }} />
            <div style={{ flex: 1, minWidth: 0, display: 'flex', gap: 6, alignItems: 'baseline' }}>
              <span style={{ fontSize: 11, fontWeight: 600, color: dark ? '#60a5fa' : '#1e4aaa', flexShrink: 0 }}>
                {pinnedMsg.sender}
              </span>
              <span style={{ fontSize: 11, color: textSecondary, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {pinnedMsg.type === 'text' ? (pinnedMsg.content || '').slice(0, 80) : `[${pinnedMsg.type}]`}
              </span>
            </div>
            <button
              type="button"
              aria-label="Unpin"
              onClick={e => { e.stopPropagation(); handlePin(pinnedMsgId); }}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: textTertiary, padding: 0, display: 'flex', alignItems: 'center', flexShrink: 0 }}
            >
              <X size={13} />
            </button>
          </div>
        )}

        {/* Messages — drag-anywhere wrapper */}
        <div
          {...getDragRootProps()}
          style={{ flex: 1, position: 'relative', display: 'flex', flexDirection: 'column', minHeight: 0 }}
        >
          <input {...getDragInputProps()} />

          {/* Drop overlay */}
          {isDragActive && (
            <div style={{
              position: 'absolute', inset: 0, zIndex: 20, pointerEvents: 'none',
              background: dark ? 'rgba(96,165,250,0.06)' : 'rgba(30,74,170,0.04)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <div style={{
                background: dark ? 'rgba(8,14,24,0.88)' : 'rgba(255,255,255,0.92)',
                backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)',
                border: dark ? '1px solid rgba(96,165,250,0.35)' : '1px solid rgba(30,74,170,0.25)',
                borderRadius: 18, padding: '20px 36px',
                display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10,
                boxShadow: '0 8px 32px rgba(0,0,0,0.18)',
              }}>
                <Paperclip size={26} style={{ color: dark ? '#60a5fa' : '#1e4aaa' }} />
                <span style={{ fontSize: 14, fontWeight: 500, color: dark ? '#60a5fa' : '#1e4aaa', fontFamily: "'DM Sans', sans-serif" }}>
                  Drop to attach
                </span>
              </div>
            </div>
          )}

          <div
            ref={messagesContainerRef}
            onScroll={handleScroll}
            style={{
              flex: 1,
              overflowY: 'auto',
              padding: '20px 28px 12px',
              display: 'flex',
              flexDirection: 'column',
            }}
          >
          {currentMessages.length === 0 && (
            <div style={{ textAlign: 'center', color: textTertiary, fontSize: 13, marginTop: 60 }}>
              No messages yet. Say hello!
            </div>
          )}
          {currentMessages.map((msg, i) => renderMessage(msg, i))}

          {/* Typing indicator */}
          {activeTypers.length > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 0 4px', marginTop: 6 }}>
              <div style={{ display: 'flex', gap: 3, alignItems: 'center' }}>
                {[0, 1, 2].map(i => (
                  <div
                    key={i}
                    style={{
                      width: 5, height: 5, borderRadius: '50%',
                      background: textTertiary,
                      animation: `typing-bounce 1.2s ${i * 0.2}s ease-in-out infinite`,
                    }}
                  />
                ))}
              </div>
              <span style={{ fontSize: 12, color: textTertiary, fontStyle: 'italic' }}>
                {activeTypers.join(', ')} {activeTypers.length === 1 ? 'is' : 'are'} typing...
              </span>
            </div>
          )}

          <div ref={messagesEndRef} />

          {/* New messages pill — sticky at bottom of scroll area */}
          {unseenCount > 0 && (
            <button
              type="button"
              onClick={scrollToBottom}
              style={{
                position: 'sticky',
                bottom: 12,
                alignSelf: 'center',
                background: 'linear-gradient(135deg, #1e4aaa, #0a5e40)',
                color: '#fff',
                border: 'none',
                borderRadius: 20,
                padding: '6px 16px',
                fontSize: 12,
                fontWeight: 500,
                cursor: 'pointer',
                boxShadow: '0 4px 16px rgba(30,80,180,0.35)',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                fontFamily: "'DM Sans', sans-serif",
                transition: 'all 0.18s ease',
              }}
            >
              <ChevronDown size={13} />
              {unseenCount} new {unseenCount === 1 ? 'message' : 'messages'}
            </button>
          )}
          </div>{/* end inner scroll div */}
        </div>{/* end drag wrapper */}

        {/* Slash command hint menu */}
        {slashMatches.length > 0 && (
          <div
            style={{
              ...glassSurface,
              backdropFilter: 'blur(24px) saturate(180%)',
              WebkitBackdropFilter: 'blur(24px) saturate(180%)',
              borderLeft: 'none', borderRight: 'none', borderBottom: 'none',
              borderTop: glassSurface.border,
              padding: '6px 10px',
              flexShrink: 0,
              display: 'flex', flexDirection: 'column', gap: 2,
            }}
          >
            {slashMatches.map(c => (
              <button
                key={c.cmd}
                type="button"
                onMouseDown={(e) => { e.preventDefault(); setInput(`/${c.cmd}${c.args ? ' ' : ''}`); }}
                style={{
                  display: 'flex', alignItems: 'center', gap: 8,
                  padding: '6px 10px', borderRadius: 8,
                  background: 'transparent',
                  border: '1px solid transparent',
                  cursor: 'pointer', textAlign: 'left', outline: 'none',
                  fontFamily: "'DM Sans', sans-serif",
                  transition: 'background 0.12s ease',
                }}
                onMouseEnter={e => e.currentTarget.style.background = dark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.04)'}
                onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
              >
                <span style={{ fontSize: 13, fontWeight: 600, color: dark ? '#60a5fa' : '#1e4aaa', minWidth: 80 }}>
                  /{c.cmd}
                </span>
                {c.args && (
                  <span style={{ fontSize: 12, color: textTertiary }}>{c.args}</span>
                )}
                <span style={{ fontSize: 12, color: textSecondary, marginLeft: 'auto' }}>{c.desc}</span>
              </button>
            ))}
          </div>
        )}

        {/* @mention suggestions popup */}
        {mentionSuggestions.length > 0 && (
          <div
            style={{
              ...glassSurface,
              backdropFilter: 'blur(24px) saturate(180%)',
              WebkitBackdropFilter: 'blur(24px) saturate(180%)',
              borderLeft: 'none', borderRight: 'none', borderBottom: 'none',
              borderTop: glassSurface.border,
              padding: '6px 10px',
              flexShrink: 0,
              display: 'flex', flexDirection: 'column', gap: 2,
            }}
          >
            {mentionSuggestions.map(user => (
              <button
                key={user}
                type="button"
                onMouseDown={e => { e.preventDefault(); insertMention(user); }}
                style={{
                  display: 'flex', alignItems: 'center', gap: 8,
                  width: '100%', padding: '6px 10px', borderRadius: 8,
                  background: 'transparent', border: '1px solid transparent',
                  cursor: 'pointer', fontFamily: "'DM Sans', sans-serif",
                  color: textPrimary, fontSize: 13, textAlign: 'left',
                  transition: 'background 0.12s ease', outline: 'none',
                }}
                onMouseEnter={e => { e.currentTarget.style.background = dark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.04)'; }}
                onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}
              >
                <Avatar user={user} size={22} />
                <span style={{ fontWeight: 500 }}>@{user}</span>
              </button>
            ))}
          </div>
        )}

        {/* Reply-to strip */}
        {replyTo && (
          <div
            style={{
              ...glassSurface,
              borderLeft: 'none', borderRight: 'none', borderBottom: 'none',
              borderTop: glassSurface.border,
              padding: '8px 16px',
              display: 'flex', alignItems: 'center', gap: 10,
              flexShrink: 0,
            }}
          >
            <Reply size={13} style={{ color: dark ? '#60a5fa' : '#1e4aaa', flexShrink: 0 }} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <span style={{ fontSize: 11, fontWeight: 600, color: dark ? '#60a5fa' : '#1e4aaa', marginRight: 6 }}>
                {replyTo.sender}
              </span>
              <span style={{ fontSize: 12, color: textSecondary, display: 'inline', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {replyTo.type === 'text' ? (replyTo.content || '').slice(0, 60) : `[${replyTo.type}]`}
              </span>
            </div>
            <button
              type="button"
              aria-label="Cancel reply"
              onClick={() => setReplyTo(null)}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: textTertiary, padding: 0, display: 'flex', alignItems: 'center', flexShrink: 0 }}
            >
              <X size={15} />
            </button>
          </div>
        )}

        {/* Selected file preview */}
        {selectedFile && (
          <div
            style={{
              ...glassSurface,
              borderLeft: 'none', borderRight: 'none', borderBottom: 'none',
              borderTop: glassSurface.border,
              padding: '10px 20px',
              display: 'flex', alignItems: 'center', gap: 10,
              flexShrink: 0,
            }}
          >
            <span style={{ fontSize: 13, color: textSecondary, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {selectedFile.name}
            </span>
            {/* View-once toggle — only for images */}
            {selectedFile.type?.startsWith('image/') && (
              <button
                type="button"
                title={viewOnce ? 'View once enabled' : 'Enable view once'}
                onClick={() => setViewOnce(v => !v)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 4,
                  padding: '4px 9px', borderRadius: 8, cursor: 'pointer', outline: 'none',
                  border: viewOnce ? '1px solid rgba(167,139,250,0.4)' : `1px solid ${dark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.08)'}`,
                  background: viewOnce ? 'rgba(167,139,250,0.12)' : 'transparent',
                  color: viewOnce ? '#a78bfa' : textTertiary,
                  fontSize: 11, fontWeight: 500,
                  fontFamily: "'DM Sans', sans-serif",
                  transition: 'all 0.15s ease',
                  flexShrink: 0,
                }}
              >
                <Eye size={12} />
                {viewOnce ? 'View once' : 'Once'}
              </button>
            )}
            <button
              type="button"
              onClick={() => { setSelectedFile(null); setViewOnce(false); }}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: textTertiary, display: 'flex', alignItems: 'center', flexShrink: 0 }}
            >
              <X size={16} />
            </button>
          </div>
        )}

        {/* URL preview */}
        {urlPreview && (
          <div
            style={{
              ...glassSurface,
              borderLeft: 'none', borderRight: 'none', borderBottom: 'none',
              borderTop: glassSurface.border,
              padding: '10px 20px',
              flexShrink: 0,
            }}
          >
            <UrlPreview {...urlPreview} theme={dark ? 'dark' : 'light'} />
          </div>
        )}

        {/* Input bar */}
        <div
          style={{
            ...glassSurface,
            backdropFilter: 'blur(32px) saturate(200%)',
            WebkitBackdropFilter: 'blur(32px) saturate(200%)',
            borderLeft: 'none', borderRight: 'none', borderBottom: 'none',
            borderTop: glassSurface.border,
            padding: isMobile ? '8px 10px' : '12px 16px',
            paddingBottom: isMobile ? 'calc(8px + env(safe-area-inset-bottom))' : '12px',
            display: 'flex', alignItems: isMobile ? 'stretch' : 'center', gap: isMobile ? 8 : 10,
            flexDirection: isMobile ? 'column' : 'row',
            flexShrink: 0,
          }}
        >
          {/* Mobile top row: action buttons */}
          {isMobile && (
            <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 2 }}>
              <IconBtn dark={dark} title="Attach file" onClick={() => setIsFileOpen(true)}>
                <Paperclip size={17} />
              </IconBtn>
              <IconBtn dark={dark} title="Share location" onClick={handleLocationShare}>
                <MapPin size={17} />
              </IconBtn>
              <VoiceRecorder
                dark={dark}
                onRecordingComplete={(file) => {
                  setSelectedFile(file);
                  showToast({ title: 'Voice note ready', description: 'Press send to share.', status: 'success', duration: 2000 });
                }}
              />
              {/* Disappearing messages timer */}
              <button
                type="button"
                title={`Disappearing messages: ${EXPIRY_OPTIONS[expiryIndex].label}`}
                onClick={() => setExpiryIndex(i => (i + 1) % EXPIRY_OPTIONS.length)}
                style={{
                  height: 36, borderRadius: 18,
                  padding: expiryIndex > 0 ? '0 10px' : '0',
                  width: expiryIndex > 0 ? 'auto' : 36,
                  border: expiryIndex > 0
                    ? '1px solid rgba(245,158,11,0.4)'
                    : dark ? '1px solid rgba(255,255,255,0.1)' : '1px solid rgba(255,255,255,0.55)',
                  background: expiryIndex > 0
                    ? 'rgba(245,158,11,0.12)'
                    : dark ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.5)',
                  backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)',
                  cursor: 'pointer', outline: 'none',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4,
                  flexShrink: 0,
                  color: expiryIndex > 0 ? '#f59e0b' : dark ? 'rgba(238,242,255,0.6)' : 'rgba(17,24,39,0.55)',
                  transition: 'all 0.18s ease',
                  fontFamily: "'DM Sans', sans-serif", fontSize: 11, fontWeight: 600,
                }}
              >
                <Timer size={15} />
                {expiryIndex > 0 && EXPIRY_OPTIONS[expiryIndex].label}
              </button>
              <div style={{ position: 'relative' }}>
                <IconBtn dark={dark} title="Send GIF" onClick={() => setIsGifOpen(v => !v)}>
                  <Film size={16} />
                </IconBtn>
                {isGifOpen && (
                  <div
                    style={{
                      position: 'absolute',
                      bottom: 'calc(100% + 8px)',
                      left: 0,
                      transform: 'none',
                      zIndex: 60,
                    }}
                  >
                    <GifPicker
                      dark={dark}
                      onSelect={handleGifSelect}
                      onClose={() => setIsGifOpen(false)}
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Desktop action buttons (inline with input) */}
          {!isMobile && (
            <>
              <IconBtn dark={dark} title="Attach file" onClick={() => setIsFileOpen(true)}>
                <Paperclip size={17} />
              </IconBtn>
              <IconBtn dark={dark} title="Share location" onClick={handleLocationShare}>
                <MapPin size={17} />
              </IconBtn>
              <VoiceRecorder
                dark={dark}
                onRecordingComplete={(file) => {
                  setSelectedFile(file);
                  showToast({ title: 'Voice note ready', description: 'Press send to share.', status: 'success', duration: 2000 });
                }}
              />
              {/* Disappearing messages timer */}
              <div style={{ position: 'relative' }}>
                <button
                  type="button"
                  title={`Disappearing messages: ${EXPIRY_OPTIONS[expiryIndex].label}`}
                  onClick={() => setExpiryIndex(i => (i + 1) % EXPIRY_OPTIONS.length)}
                  style={{
                    height: 36, borderRadius: 18,
                    padding: expiryIndex > 0 ? '0 10px' : '0',
                    width: expiryIndex > 0 ? 'auto' : 36,
                    border: expiryIndex > 0
                      ? '1px solid rgba(245,158,11,0.4)'
                      : dark ? '1px solid rgba(255,255,255,0.1)' : '1px solid rgba(255,255,255,0.55)',
                    background: expiryIndex > 0
                      ? 'rgba(245,158,11,0.12)'
                      : dark ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.5)',
                    backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)',
                    cursor: 'pointer', outline: 'none',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4,
                    flexShrink: 0,
                    color: expiryIndex > 0 ? '#f59e0b' : dark ? 'rgba(238,242,255,0.6)' : 'rgba(17,24,39,0.55)',
                    transition: 'all 0.18s ease',
                    fontFamily: "'DM Sans', sans-serif", fontSize: 11, fontWeight: 600,
                  }}
                >
                  <Timer size={15} />
                  {expiryIndex > 0 && EXPIRY_OPTIONS[expiryIndex].label}
                </button>
              </div>

              <div style={{ position: 'relative' }}>
                <IconBtn dark={dark} title="Send GIF" onClick={() => setIsGifOpen(v => !v)}>
                  <Film size={16} />
                </IconBtn>
                {isGifOpen && (
                  <div
                    style={{
                      position: 'absolute',
                      bottom: 'calc(100% + 10px)',
                      left: '50%',
                      transform: 'translateX(-50%)',
                      zIndex: 60,
                    }}
                  >
                    <GifPicker
                      dark={dark}
                      onSelect={handleGifSelect}
                      onClose={() => setIsGifOpen(false)}
                    />
                  </div>
                )}
              </div>
            </>
          )}

          {/* Text input + emoji + send (bottom row on mobile, inline on desktop) */}
          <div style={{ display: 'flex', alignItems: 'center', gap: isMobile ? 8 : 10, flex: isMobile ? undefined : 1 }}>
          {/* Text input */}
          <div
            style={{
              flex: 1,
              display: 'flex', alignItems: 'center',
              background: dark ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.6)',
              border: dark ? '1px solid rgba(255,255,255,0.1)' : '1px solid rgba(255,255,255,0.75)',
              borderRadius: 14,
              padding: '0 14px',
              gap: 8, minHeight: 44,
            }}
          >
            <input
              value={input}
              onChange={handleInputChange}
              onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && send()}
              placeholder={isMobile ? `Message ${activeTab?.label || '#general'}...` : `Message ${activeTab?.topic === 'chat' ? '#general' : activeTab?.label}... (Shift+Enter for newline)`}
              style={{
                flex: 1, background: 'none', border: 'none', outline: 'none',
                fontSize: isMobile ? 16 : 14, padding: '10px 0',
                color: textPrimary, fontFamily: "'DM Sans', sans-serif",
              }}
            />
            <EmojiPickerButton
              onEmojiSelect={(emoji) => setInput((prev) => prev + emoji)}
              dark={dark}
            />
          </div>

          {/* Send */}
          <button
            type="button"
            onClick={send}
            title="Send message"
            style={{
              width: 44, height: 44, borderRadius: '50%',
              border: 'none',
              background: canSend
                ? 'linear-gradient(135deg, #1e4aaa, #0a5e40)'
                : dark ? 'rgba(255,255,255,0.08)' : 'rgba(200,210,220,0.4)',
              color: canSend ? '#fff' : textTertiary,
              cursor: canSend ? 'pointer' : 'default',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              boxShadow: canSend ? '0 4px 18px rgba(30,80,180,0.32)' : 'none',
              transition: 'all 0.2s ease',
              flexShrink: 0, outline: 'none',
            }}
          >
            <ArrowUp size={18} />
          </button>
          </div>
        </div>
      </main>

      {/* ── File upload modal ──────────────────────────────────────────── */}
      {isFileOpen && (
        <div
          style={{
            position: 'fixed', inset: 0, zIndex: 50,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: dark ? 'rgba(0,0,0,0.55)' : 'rgba(0,0,0,0.28)',
            padding: 16,
            backdropFilter: 'blur(4px)',
            WebkitBackdropFilter: 'blur(4px)',
          }}
          onClick={(e) => { if (e.target === e.currentTarget) setIsFileOpen(false); }}
        >
          <div
            style={{
              ...glassPanel,
              backdropFilter: 'blur(32px) saturate(200%)',
              WebkitBackdropFilter: 'blur(32px) saturate(200%)',
              borderRadius: 24, padding: 28,
              width: '100%', maxWidth: 480,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
              <span style={{ fontSize: 15, fontWeight: 500, color: textPrimary }}>Attach File</span>
              <IconBtn dark={dark} title="Close" onClick={() => setIsFileOpen(false)} style={{ width: 32, height: 32 }}>
                <X size={15} />
              </IconBtn>
            </div>
            <FileUpload onFileSelect={(file) => { handleFileSelect(file); setIsFileOpen(false); }} dark={dark} />
          </div>
        </div>
      )}

      {/* ── Image gallery lightbox ────────────────────────────────────── */}
      {galleryState && <ImageGallery state={galleryState} setState={setGalleryState} />}

      {/* ── Search modal ───────────────────────────────────────────────── */}
      {isSearchOpen && (
        <div
          style={{
            position: 'fixed', inset: 0, zIndex: 50,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: dark ? 'rgba(0,0,0,0.55)' : 'rgba(0,0,0,0.28)',
            padding: 16,
            backdropFilter: 'blur(4px)',
            WebkitBackdropFilter: 'blur(4px)',
          }}
          onClick={(e) => { if (e.target === e.currentTarget) setIsSearchOpen(false); }}
        >
          <div
            style={{
              ...glassPanel,
              backdropFilter: 'blur(32px) saturate(200%)',
              WebkitBackdropFilter: 'blur(32px) saturate(200%)',
              borderRadius: 24, padding: 28,
              width: '100%', maxWidth: 560,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
              <span style={{ fontSize: 15, fontWeight: 500, color: textPrimary }}>Search Messages</span>
              <IconBtn dark={dark} title="Close" onClick={() => setIsSearchOpen(false)} style={{ width: 32, height: 32 }}>
                <X size={15} />
              </IconBtn>
            </div>
            <MessageSearch messages={currentMessages} onSearchResultClick={handleSearchResultClick} dark={dark} />
          </div>
        </div>
      )}
    </div>
  );
}
