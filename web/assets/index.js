const root = document.getElementById("root");
const user = localStorage.getItem("user");
let inputValue = null;
let messageConfigBlock = null;
let messageConfigIsOpened = false;

/* =====================================
   ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ
===================================== */

function destroyMessageConfig() {
  if (messageConfigBlock) {
    messageConfigBlock.remove();
    messageConfigBlock = null;
    messageConfigIsOpened = false;
  }
}

function createElement(tag, classNames = [], attrs = {}) {
  const el = document.createElement(tag);
  if (Array.isArray(classNames)) el.classList.add(...classNames);
  Object.entries(attrs).forEach(([key, value]) => el.setAttribute(key, value));
  return el;
}

function formatDate(dateStr) {
  const date = new Date(dateStr);
  const now = new Date();

  const sameDay = date.toDateString() === now.toDateString();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const sameYesterday = date.toDateString() === yesterday.toDateString();

  if (sameDay) return "Today";
  if (sameYesterday) return "Yesterday";
  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatTime(dateStr) {
  const date = new Date(dateStr);
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

/* =====================================
   ЗАГРУЗКА СООБЩЕНИЙ
===================================== */

async function loadMessages() {
  try {
    const res = await fetch('/api/messages');
    if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);

    const { messages } = await res.json();

    // Удаляем старый контейнер
    document.querySelector('.messages-container')?.remove();

    // Создаем контейнеры
    const container = createElement("div", ["messages-container"]);
    const wrapper = createElement("div", ["messages-wrapper"]);
    container.appendChild(wrapper);
    root.appendChild(container);

    let lastDate = null;

    messages.forEach((message) => {
      // Используем created_at для дат разделителей
      const msgDate = formatDate(message.created_at);
      if (msgDate !== lastDate) {
        const dateDivider = createElement("div", ["date-divider"]);
        dateDivider.innerText = msgDate;
        wrapper.appendChild(dateDivider);
        lastDate = msgDate;
      }

      const isMine = message.username === user;
      const messageDiv = createElement("div", ["message"]);
      messageDiv.dataset.uuid = message.uuid;
      if (isMine) messageDiv.classList.add("message-of-mine");

      const avatarDiv = createElement("div", ["avatar-div"]);
      const avatarImg = createElement("img", ["avatar"], {
        src: message.avatar || "./assets/img/default-avatar.png",
        alt: "Avatar",
      });
      avatarDiv.appendChild(avatarImg);

      const messageContent = createElement("div", ["message-content"]);
      const header = createElement("div", ["message-header"]);

      const usernameP = createElement("p", ["username"]);
      usernameP.innerText = message.username;

      const timeP = createElement("span", ["time"]);
      timeP.innerText = formatTime(message.created_at);

      header.append(usernameP, timeP);

      const contentP = createElement("p", ["content"]);
      contentP.innerHTML = message.content;

      if (message.was_edited === "true") {
        const editedMark = createElement("span", ["edited-mark"]);
        editedMark.innerText = " (edited)";
        contentP.appendChild(editedMark);
      }

      messageContent.append(header, contentP);

      if (isMine) {
        const configBtn = createElement("button", ["config-button"]);
        configBtn.innerHTML = "⋮";
        configBtn.type = "button";
        messageDiv.appendChild(configBtn);

        configBtn.addEventListener("click", (event) => {
          event.stopPropagation();
          if (messageConfigIsOpened) return;

          const rect = configBtn.getBoundingClientRect();
          messageConfigBlock = createElement("div", ["message-config"], {
            style: `top: ${rect.bottom + window.scrollY}px; left: ${rect.left}px;`,
          });

          const btnEdit = createElement("button", ["menu-item"]);
          const btnDelete = createElement("button", ["menu-item"]);
          btnEdit.innerText = "✏️ Edit";
          btnDelete.innerText = "🗑️ Delete";

          messageConfigBlock.append(btnEdit, btnDelete);
          root.appendChild(messageConfigBlock);
          messageConfigIsOpened = true;

          const handleOutsideClick = (e) => {
            if (!messageConfigBlock.contains(e.target) && e.target !== configBtn) {
              destroyMessageConfig();
              document.removeEventListener("click", handleOutsideClick);
            }
          };
          setTimeout(() => {
            document.addEventListener("click", handleOutsideClick);
          }, 0);

          btnEdit.addEventListener("click", async () => {
            destroyMessageConfig();
            const newContent = prompt("Edit message:", message.content);
            if (newContent === null || newContent.trim() === "") return;

            await fetch(`/api/messages/${message.uuid}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ content: newContent }),
            });
            await loadMessages();
          });

          btnDelete.addEventListener("click", async () => {
            const confirmDelete = confirm("Delete this message?");
            if (!confirmDelete) return;
            await fetch(`/api/messages/${message.uuid}`, { method: "DELETE" });
            await loadMessages();
          });
        });

        configBtn.addEventListener("dblclick", (event) => {
          event.stopPropagation();
          destroyMessageConfig();
        });
      }

      if (isMine) {
        messageDiv.append(messageContent, avatarDiv);
      } else {
        messageDiv.append(avatarDiv, messageContent);
      }

      wrapper.appendChild(messageDiv);
    });

    wrapper.scrollTop = wrapper.scrollHeight;

  } catch (error) {
    console.error("Error fetching messages:", error);
  }
}


/* =====================================
   ОБНОВЛЕНИЕ АВАТАРКИ
===================================== */

function updateMessageAvatars(username, newAvatarUrl) {
  const messages = document.querySelectorAll('.message');
  
  messages.forEach(message => {
    const messageUsername = message.querySelector('.username')?.textContent;
    
    if (messageUsername === username) {
      const avatarImg = message.querySelector('.avatar');
      if (avatarImg) {
        avatarImg.src = newAvatarUrl;
      }
    }
  });
  
  console.log(`✅ Updated avatars for user: ${username}`);
}

/* =====================================
   ЭМОДЗИ-ПАНЕЛЬ
===================================== */

function createEmojiPicker(targetInput) {
  const emojiPanel = createElement("div", ["emoji-panel"]);
  const emojis = ["😀","😅","😂","😊","😍","😎","😢","😡","🤔","👍","👎","🔥","❤️","✨","💀","🎉"];
  emojis.forEach((emoji) => {
    const btn = createElement("button", ["emoji-btn"]);
    btn.innerText = emoji;
    btn.addEventListener("click", () => {
      targetInput.value += emoji;
      targetInput.focus();
    });
    emojiPanel.appendChild(btn);
  });
  document.body.appendChild(emojiPanel);
  return emojiPanel;
}

/* =====================================
   ФОРМА ОТПРАВКИ
===================================== */
function initBottomFormMessage() {
  const form = createElement("form", ["bottom-form"]);
  const inputWrapper = createElement("div", ["input-wrapper"]);
  const input = createElement("textarea", ["input-message"], {
    placeholder: "Write a message...",
    rows: 1,
  });
  if (inputValue) input.value = inputValue;
  input.addEventListener("input", (e) => (inputValue = e.target.value));

  const emojiBtn = createElement("img", ["emoji-button"], {
    src: "./assets/img/smile-button.svg",
    alt: "emoji",
  });

  const sendBtn = createElement("button", ["send-button"], {
    type: "submit"  
  });
  const sendIcon = createElement("img", [], {
    src: "./assets/img/btn_send.png",
    alt: "send",
  });
  sendBtn.appendChild(sendIcon);

  inputWrapper.append(input, emojiBtn, sendBtn);
  form.append(inputWrapper);
  root.appendChild(form);

  // === Панель эмодзи ===
  const emojiPanel = createElement("div", ["emoji-panel"]);
  const emojis = ["😀","😁","😂","😅","😍","🤔","😭","😎","😡","👍","👏","💡","🔥"];
  emojis.forEach((e) => {
    const emoji = createElement("span", ["emoji-item"]);
    emoji.textContent = e;
    emoji.addEventListener("click", () => {
      input.value += e;
      input.focus();
    });
    emojiPanel.appendChild(emoji);
  });
  inputWrapper.appendChild(emojiPanel);

  emojiBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    emojiPanel.classList.toggle("active");
  });

  document.addEventListener("click", (e) => {
    if (!emojiPanel.contains(e.target) && e.target !== emojiBtn) {
      emojiPanel.classList.remove("active");
    }
  });

  input.addEventListener("input", function () {
    this.style.height = "auto";
    this.style.height = this.scrollHeight + "px";
  });

  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      form.dispatchEvent(new Event("submit"));
    }
  });


  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const content = input.value.trim();
    if (!content) return alert("Message cannot be empty");

    
    sendBtn.style.opacity = "0.5";
    try {
      const response = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          username: user, 
          content: content 
        }),
      });

      console.log("Server response:", response.status);
      
      if (!response.ok) {
        const errorText = await response.text();
        console.error("Serverv error:", errorText);
        throw new Error(`HTTP ${response.status}: ${errorText}`);
      }

      const result = await response.json();
      console.log("Message send is comlete:", result);
      
      input.value = "";
      input.style.height = "auto";
      await loadMessages();
    } catch (err) {
      console.error("Failed to send message:", err);
      alert("Failed to send message: " + err.message);
    } finally {
      sendBtn.style.opacity = "1";
    }
  });

  input.focus();
}

/* =====================================
   МЕНЮ
===================================== */


async function openProfileMenu(anchor) {
  const existingMenu = document.querySelector(".profile-menu");
  if (existingMenu) existingMenu.remove();

  const menu = document.createElement("div");
  menu.className = "profile-menu";
  document.body.appendChild(menu);

  const user = localStorage.getItem("user");
  const userData = await fetch(`/api/user?username=${encodeURIComponent(user)}`)
    .then((r) => r.json())
    .catch(() => ({ avatar: null }));

  const avatarPath = userData?.avatar || userData?.user?.avatar || null;
  const avatarUrl = avatarPath || "./assets/img/default-avatar.png";

  // === Контент меню ===
  menu.innerHTML = `
    <div class="profile-top">
      <img src="${avatarUrl}" alt="avatar" class="profile-avatar" id="profileAvatar">
      <div class="avatar-buttons">
        <button class="btn-dark" id="changePicture">Change picture</button>
        <button class="btn-red" id="deletePicture">Delete picture</button>
      </div>
    </div>

    <p class="profile-name">${user}</p>
    <button class="btn-gray" id="closeBtn">Close</button>
    <button class="btn-logout" id="logoutBtn">Logout</button>

    <input type="file" id="avatarInput" accept="image/*" style="display: none;">
  `;

  // === Позиционирование ===
  const rect = anchor.getBoundingClientRect();
  menu.style.position = "fixed";
  menu.style.top = `${rect.bottom + 8}px`;
  menu.style.right = "16px";
  menu.style.zIndex = "100";

  // === Логика ===
  const avatarEl = menu.querySelector("#profileAvatar");
  const fileInput = menu.querySelector("#avatarInput");
  const changeBtn = menu.querySelector("#changePicture");
  const deleteBtn = menu.querySelector("#deletePicture");

  // === Изменить аватар ===
  changeBtn.onclick = () => fileInput.click();

  fileInput.onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const formData = new FormData();
    formData.append("avatar", file);
    formData.append("username", user);

    try {
      const res = await fetch(`/api/user`, {
        method: "PATCH",
        body: formData,
      });

      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();

      const newAvatarUrl = data.user.avatar || "./assets/img/default-avatar.png";
      
      // Обновляем аватар в меню профиля
      avatarEl.src = newAvatarUrl;
      
      // Обновляем аватар в хедере
      document.querySelector(".user-avatar").src = newAvatarUrl;
      
      // ОБНОВЛЯЕМ АВАТАРКИ В СООБЩЕНИЯХ
      updateMessageAvatars(user, newAvatarUrl);
      
    } catch (err) {
      console.error("Error updating avatar:", err);
      alert("Failed to update avatar");
    }
  };

  // === Удалить аватар ===
  deleteBtn.onclick = async () => {
    const confirmDelete = confirm("Delete your avatar?");
    if (!confirmDelete) return;

    try {
      const res = await fetch(`/api/user?username=${encodeURIComponent(user)}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const defaultAvatar = "./assets/img/default-avatar.png";
      
      // Обновляем аватар в меню профиля
      avatarEl.src = defaultAvatar;
      
      // Обновляем аватар в хедере
      document.querySelector(".user-avatar").src = defaultAvatar;
      
      //ОБНОВЛЯЕМ АВАТАР В СООБЩЕНИЯХ
      updateMessageAvatars(user, defaultAvatar);
      
    } catch (err) {
      console.error("Error deleting avatar:", err);
      alert("Failed to delete avatar");
    }
  };

  // === Кнопки меню ===
  menu.querySelector("#logoutBtn").onclick = () => {
    localStorage.removeItem("user");
    location.reload();
  };

  menu.querySelector("#closeBtn").onclick = () => menu.remove();

  document.addEventListener("click", (e) => {
    if (!menu.contains(e.target) && e.target !== anchor) menu.remove();
  });
}


/* =====================================
   ИНИЦИАЛИЗАЦИЯ
===================================== */

if (user) {
  (async () => {
    const header = createElement("header", ["auth-header"]);
    const headerDiv = createElement("div", ["auth"]);

    // ==== Левая часть: аватар, ник и онлайн ====
    const userInfo = createElement("div", ["user-info"]);

    
    const userData = await fetch(`/api/user?username=${encodeURIComponent(user)}`)
       .then((r) => r.json())
       .catch(() => ({ avatar: null }));

      const avatarPath =
      userData?.avatar ||
      userData?.user?.avatar ||
      null;

      
      const avatarUrl = avatarPath || "./assets/img/default-avatar.png";

    const avatar = createElement("img", ["user-avatar"], {
    src: avatarUrl,
    alt: "avatar",
    width: 42,
    height: 42,
    });

    const userText = createElement("div", ["user-text"]);
    const usernameSpan = createElement("span", ["username-text"]);
    usernameSpan.innerText = user;

    const statusSpan = createElement("span", ["user-status"]);
    statusSpan.innerText = "Online";

    userText.append(usernameSpan, statusSpan);
    userInfo.append(avatar, userText);

    // ==== Правая часть: кнопка меню ====
    const profileBtn = createElement("button", ["header-button"], { type: "button" });
    const profileIcon = createElement("img", [], {
      src: "./assets/img/icon.svg",
      alt: "Profile",
      width: 24,
      height: 24,
    });
    profileBtn.appendChild(profileIcon);
    profileBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      openProfileMenu(profileBtn);
    });

    headerDiv.append(userInfo, profileBtn);
    
    header.appendChild(headerDiv);
    root.appendChild(header);

    await loadMessages();
    initBottomFormMessage();
  })();
}
 else {
    // ===== До авторизации =====
    const container = createElement("div", ["login-container"]);

    const img = createElement("img", ["loginImg"], {
        src: "./assets/img/login.png",
        alt: "picture",
        width: 625,
        height: 617
    });

    const loginDiv = createElement("div", ["login"]);
    const textContainer = createElement("div", ["text-container"]);

    const h1 = createElement("h1", ["login-h"]);
    h1.innerText = "Identify Yourself!";

    const p = createElement("p", ["login-p"]);
    p.innerText = "Pick a name. We promise it's easier than debugging a CSS issue";

    textContainer.append(h1, p);

    const form = createElement("form", ["login-form"]);
    const inputGroup = createElement("div", ["input-group"]);

    const title = createElement("h2", ["login-title"]);
    title.innerText = "Enter your name";

    const input = createElement("input", ["login-input"], {
        type: "text",
        placeholder: "user123",
        id: "login-input",
        required: true,
    });

    const joinBtn = createElement("button", ["login-button"], { type: "submit" });
    joinBtn.innerText = "Join";

    inputGroup.append(title, input);
    form.append(inputGroup, joinBtn);
    loginDiv.append(textContainer, form);
    container.append(loginDiv, img);
    root.appendChild(container);

    form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const username = input.value.trim();
        if (!username) return alert("Please enter a username");

        try {
            const res = await fetch(`/api/user?username=${encodeURIComponent(username)}`);
            if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);

            await res.json();
            localStorage.setItem("user", username);
            document.location.reload();
        } catch (err) {
            console.error("Error:", err);
            alert("Error: " + err.message);
        }
    });
}
