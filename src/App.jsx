import React from 'react';
import { useEffect, useRef, useState } from "react";
import { hasSupabaseConfig, supabase } from "./supabase.js";

const CHANNEL_NAME = "room:demo:messages";

function App() {
  const [name, setName] = useState(
    () => localStorage.getItem("button_username") || ""
  );
  const [draftName, setDraftName] = useState(
    () => localStorage.getItem("button_username") || ""
  );
  const [editingName, setEditingName] = useState(
    () => !localStorage.getItem("button_username")
  );
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [connection, setConnection] = useState("connecting");
  const [toast, setToast] = useState(null);
  const channelRef = useRef(null);
  const toastTimerRef = useRef(null);

  function showToast(message, type = "success") {
    window.clearTimeout(toastTimerRef.current);
    setToast({ message, type });
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3000);
  }

  function saveName(event) {
    event.preventDefault();
    const cleanName = draftName.trim().slice(0, 30);
    if (!cleanName) return;
    localStorage.setItem("button_username", cleanName);
    setName(cleanName);
    setEditingName(false);
  }

  useEffect(() => {
    if (!name || !hasSupabaseConfig) return undefined;

    let active = true;
    const presenceKey = crypto.randomUUID();
    const channel = supabase.channel(CHANNEL_NAME, {
      config: {
        broadcast: { self: false },
        presence: { key: presenceKey }
      }
    });

    channelRef.current = channel;

    const syncUsers = () => {
      if (!active) return;
      const state = channel.presenceState();
      const users = Object.entries(state).flatMap(([key, metas]) =>
        metas.map((meta, index) => ({
          id: `${key}-${index}`,
          name: typeof meta.user === "string" ? meta.user : "Участник"
        }))
      );
      setOnlineUsers(users);
    };

    channel
      .on("broadcast", { event: "button_pressed" }, ({ payload }) => {
        if (!active || !payload || typeof payload.user !== "string") return;
        showToast(`${payload.user} нажал кнопку!`);
      })
      .on("presence", { event: "sync" }, syncUsers)
      .on("presence", { event: "join" }, syncUsers)
      .on("presence", { event: "leave" }, syncUsers)
      .subscribe(async (status) => {
        if (!active) return;

        if (status === "SUBSCRIBED") {
          setConnection("connected");
          const { error } = await channel.track({
            user: name,
            online_at: new Date().toISOString()
          });
          if (error && active) {
            setConnection("error");
            showToast("Не удалось включить онлайн-статус", "error");
          }
          syncUsers();
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          setConnection("error");
        } else if (status === "CLOSED") {
          setConnection("disconnected");
        }
      });

    return () => {
      active = false;
      channelRef.current = null;
      supabase.removeChannel(channel);
    };
  }, [name]);

  useEffect(() => () => window.clearTimeout(toastTimerRef.current), []);

  async function handlePress() {
    const channel = channelRef.current;
    if (!channel || connection !== "connected") {
      showToast("Нет подключения к комнате", "error");
      return;
    }

    const { error } = await channel.send({
      type: "broadcast",
      event: "button_pressed",
      payload: {
        user: name,
        timestamp: Date.now()
      }
    });

    if (error) {
      showToast("Не удалось отправить уведомление", "error");
    } else {
      showToast("Вы нажали");
    }
  }

  if (!hasSupabaseConfig) {
    return (
      <main className="page">
        <section className="setup-card">
          <div className="brand-mark">✦</div>
          <p className="eyebrow">ТРЕБУЕТСЯ НАСТРОЙКА</p>
          <h1>Подключи Supabase</h1>
          <p className="muted">
            Проект готов. Чтобы включить общие уведомления и список онлайн,
            добавь URL и publishable/anon key в файл <code>.env</code>.
          </p>
          <div className="code-hint">
            <code>VITE_SUPABASE_URL=...</code>
            <code>VITE_SUPABASE_ANON_KEY=...</code>
          </div>
          <p className="small muted">
            Скопируй <code>.env.example</code> в <code>.env</code>, заполни
            значения и перезапусти dev-сервер.
          </p>
        </section>
      </main>
    );
  }

  if (editingName) {
    return (
      <main className="page">
        <section className="name-card">
          <div className="brand-mark">✦</div>
          <p className="eyebrow">КОМНАТА · DEMO</p>
          <h1>Как тебя показывать?</h1>
          <p className="muted">
            Имя будет видно другим участникам комнаты. Регистрация не нужна.
          </p>
          <form onSubmit={saveName} className="name-form">
            <label htmlFor="display-name">Твоё имя</label>
            <input
              id="display-name"
              value={draftName}
              onChange={(event) => setDraftName(event.target.value)}
              placeholder="Например, Алекс"
              maxLength={30}
              autoComplete="nickname"
              required
            />
            <button className="primary-button" type="submit">
              Войти в комнату <span aria-hidden="true">→</span>
            </button>
          </form>
        </section>
      </main>
    );
  }

  return (
    <main className="page">
      {toast && (
        <div className={`toast ${toast.type}`} role="status" aria-live="polite">
          <span className="toast-symbol">{toast.type === "success" ? "✓" : "!"}</span>
          {toast.message}
        </div>
      )}

      <header className="topbar">
        <a className="brand" href="/" aria-label="Button Live — главная">
          <span className="brand-mark small-mark">✦</span>
          <span>button<span className="brand-accent">live</span></span>
        </a>
        <button
          className="profile-button"
          onClick={() => {
            setDraftName(name);
            setEditingName(true);
          }}
        >
          <span className="profile-avatar">{name.charAt(0).toUpperCase()}</span>
          <span className="profile-name">{name}</span>
          <span className="edit-label">Изменить</span>
        </button>
      </header>

      <section className="hero-card">
        <div className={`connection-pill ${connection}`}>
          <span className="connection-dot" />
          {connection === "connected"
            ? "СОЕДИНЕНИЕ АКТИВНО"
            : connection === "error"
              ? "ОШИБКА СОЕДИНЕНИЯ"
              : connection === "disconnected"
                ? "ОТКЛЮЧЕНО"
                : "ПОДКЛЮЧАЕМСЯ"}
        </div>

        <div className="hero-orbit" aria-hidden="true">
          <div className="orbit-ring ring-one" />
          <div className="orbit-ring ring-two" />
          <div className="hero-bolt">↯</div>
        </div>

        <p className="eyebrow">ОДНО НАЖАТИЕ — И ВСЕ УЗНАЮТ</p>
        <h1>Кнопка-<span>уведомление</span></h1>
        <p className="hero-description">
          Нажми — и участники комнаты мгновенно получат уведомление.
        </p>

        <button
          className="press-button"
          onClick={handlePress}
          disabled={connection !== "connected"}
        >
          <span>Нажать</span>
          <span className="press-arrow" aria-hidden="true">↗</span>
        </button>
        <p className="button-caption">Уведомление увидят все подключённые участники</p>
      </section>

      <section className="people-card">
        <div className="people-header">
          <div>
            <p className="eyebrow">В ЭТОЙ КОМНАТЕ</p>
            <h2>Сейчас онлайн</h2>
          </div>
          <div className="online-count">
            <span className="count-dot" />
            {onlineUsers.length}
          </div>
        </div>

        {onlineUsers.length === 0 ? (
          <div className="empty-state">
            <span className="empty-icon">◌</span>
            <span>Пока никого не видно. Подключись к комнате.</span>
          </div>
        ) : (
          <ul className="people-list">
            {onlineUsers.map((user) => (
              <li className="person" key={user.id}>
                <span className="person-avatar">
                  {user.name.charAt(0).toUpperCase()}
                </span>
                <span className="person-name">{user.name}</span>
                {user.name === name && <span className="you-label">ЭТО ТЫ</span>}
                <span className="person-online">● онлайн</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <footer className="footer">
        <span>СОЗДАНО ДЛЯ ОБЩЕНИЯ В РЕАЛЬНОМ ВРЕМЕНИ</span>
        <span>REACT <i>·</i> SUPABASE REALTIME</span>
      </footer>
    </main>
  );
}

export default App;
