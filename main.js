import { firebaseConfig } from "./firebase-config.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  getFirestore,
  collection,
  query,
  orderBy,
  onSnapshot,
  where,
  addDoc,
  deleteDoc,
  doc,
  getDocs,
  updateDoc,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const loginScreen = document.getElementById("login-screen");
const appScreen = document.getElementById("app-screen");
const loginForm = document.getElementById("login-form");
const loginError = document.getElementById("login-error");
const logoutBtn = document.getElementById("logout-btn");
const roomsGrid = document.getElementById("rooms-grid");
const addRoomBtn = document.getElementById("add-room-btn");

const calendarModal = document.getElementById("calendar-modal");
const calendarClose = document.getElementById("calendar-close");
const calendarRoomTitle = document.getElementById("calendar-room-title");
const calendarMonthLabel = document.getElementById("calendar-month-label");
const calendarGrid = document.getElementById("calendar-grid");
const prevMonthBtn = document.getElementById("prev-month");
const nextMonthBtn = document.getElementById("next-month");

const reserveModal = document.getElementById("reserve-modal");
const reserveForm = document.getElementById("reserve-form");
const reserveDateLabel = document.getElementById("reserve-date-label");
const reserveGuest = document.getElementById("reserve-guest");
const reserveBooker = document.getElementById("reserve-booker");
const reserveReason = document.getElementById("reserve-reason");
const reserveCheckin = document.getElementById("reserve-checkin");
const reserveCheckout = document.getElementById("reserve-checkout");
const reserveError = document.getElementById("reserve-error");
const reserveBack = document.getElementById("reserve-back");
const reserveClose = document.getElementById("reserve-close");
const reserveCancelBtn = document.getElementById("reserve-cancel-btn");

const detailModal = document.getElementById("detail-modal");
const detailDateLabel = document.getElementById("detail-date-label");
const detailGuest = document.getElementById("detail-guest");
const detailBooker = document.getElementById("detail-booker");
const detailReason = document.getElementById("detail-reason");
const detailCheckin = document.getElementById("detail-checkin");
const detailCheckout = document.getElementById("detail-checkout");
const detailError = document.getElementById("detail-error");
const detailBack = document.getElementById("detail-back");
const detailClose = document.getElementById("detail-close");
const detailBackBtn = document.getElementById("detail-back-btn");
const cancelReservationBtn = document.getElementById("cancel-reservation-btn");

const dotDirtyBtn = document.getElementById("dot-dirty");
const dotCleanBtn = document.getElementById("dot-clean");
const deleteRoomBtn = document.getElementById("delete-room-btn");

const MONTH_NAMES = [
  "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran",
  "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık",
];

let currentRoom = null; // { id, number }
let currentYear = 0;
let currentMonth = 0; // 0-11
let activeDay = null; // "YYYY-MM-DD" of the day a sub-modal is open for

function toISODate(year, month, day) {
  const m = String(month + 1).padStart(2, "0");
  const d = String(day).padStart(2, "0");
  return `${year}-${m}-${d}`;
}

function todayISO() {
  const t = new Date();
  return toISODate(t.getFullYear(), t.getMonth(), t.getDate());
}

function isRoomDirty(room, allReservations) {
  if (room.manualDirty === true) return true;
  const today = todayISO();
  if (room.cleanedDate === today) return false;
  return allReservations.some((r) => r.roomId === room.id && r.checkOut === today);
}

function rangesOverlapInclusive(aStart, aEnd, bStart, bEnd) {
  return aStart <= bEnd && bStart <= aEnd;
}

// ---------- AUTH ----------

onAuthStateChanged(auth, (user) => {
  if (user) {
    loginScreen.classList.add("hidden");
    appScreen.classList.remove("hidden");
    listenToRooms();
  } else {
    appScreen.classList.add("hidden");
    loginScreen.classList.remove("hidden");
  }
});

loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  loginError.textContent = "";
  const email = document.getElementById("login-email").value.trim();
  const password = document.getElementById("login-password").value;
  try {
    await signInWithEmailAndPassword(auth, email, password);
    loginForm.reset();
  } catch (err) {
    loginError.textContent = "Giriş başarısız: " + err.message;
  }
});

logoutBtn.addEventListener("click", () => signOut(auth));

// ---------- ROOMS ----------

let allRooms = [];
let allReservations = [];

function renderRoomsGrid() {
  roomsGrid.innerHTML = "";
  allRooms.forEach((room) => {
    const card = document.createElement("div");
    card.className = "room-card" + (isRoomDirty(room, allReservations) ? " dirty" : "");
    card.innerHTML = `
      <span class="room-card-icon">🚪</span>
      <span class="room-card-number">${room.number}</span>
      <span class="room-card-label">ODA</span>
    `;
    card.addEventListener("click", () => openCalendar(room));
    roomsGrid.appendChild(card);
  });
}

function listenToRooms() {
  const roomsQuery = query(collection(db, "rooms"), orderBy("number"));
  onSnapshot(roomsQuery, (snapshot) => {
    allRooms = snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }));
    renderRoomsGrid();
  });

  onSnapshot(collection(db, "reservations"), (snapshot) => {
    allReservations = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
    renderRoomsGrid();
  });
}

addRoomBtn.addEventListener("click", async () => {
  const number = prompt("Yeni oda numarası:");
  if (!number) return;
  await addDoc(collection(db, "rooms"), { number: number.trim() });
});

// ---------- CALENDAR ----------

async function openCalendar(room) {
  currentRoom = room;
  const today = new Date();
  currentYear = today.getFullYear();
  currentMonth = today.getMonth();
  calendarRoomTitle.textContent = "Oda " + room.number;
  calendarModal.classList.remove("hidden");
  renderCleaningDots();
  await renderCalendar();
}

function renderCleaningDots() {
  const dirty = isRoomDirty(currentRoom, allReservations);
  dotDirtyBtn.classList.toggle("active", dirty);
  dotCleanBtn.classList.toggle("active", !dirty);
}

dotDirtyBtn.addEventListener("click", async () => {
  await updateDoc(doc(db, "rooms", currentRoom.id), { manualDirty: true });
  currentRoom.manualDirty = true;
  renderCleaningDots();
});

dotCleanBtn.addEventListener("click", async () => {
  const today = todayISO();
  await updateDoc(doc(db, "rooms", currentRoom.id), {
    manualDirty: false,
    cleanedDate: today,
  });
  currentRoom.manualDirty = false;
  currentRoom.cleanedDate = today;
  renderCleaningDots();
});

calendarClose.addEventListener("click", () => {
  calendarModal.classList.add("hidden");
  currentRoom = null;
});

deleteRoomBtn.addEventListener("click", async () => {
  const confirmed = confirm(
    `Oda ${currentRoom.number} silinecek ve bu odaya ait tüm rezervasyonlar kalıcı olarak kaldırılacak. Onaylıyor musun?`
  );
  if (!confirmed) return;

  const reservations = await getRoomReservations(currentRoom.id);
  await Promise.all(reservations.map((r) => deleteDoc(doc(db, "reservations", r.id))));
  await deleteDoc(doc(db, "rooms", currentRoom.id));

  calendarModal.classList.add("hidden");
  currentRoom = null;
});

prevMonthBtn.addEventListener("click", () => {
  currentMonth -= 1;
  if (currentMonth < 0) {
    currentMonth = 11;
    currentYear -= 1;
  }
  renderCalendar();
});

nextMonthBtn.addEventListener("click", () => {
  currentMonth += 1;
  if (currentMonth > 11) {
    currentMonth = 0;
    currentYear += 1;
  }
  renderCalendar();
});

async function getRoomReservations(roomId) {
  const q = query(collection(db, "reservations"), where("roomId", "==", roomId));
  const snapshot = await getDocs(q);
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}

function findReservationForDate(reservations, isoDate) {
  return reservations.find((r) => r.checkIn <= isoDate && isoDate <= r.checkOut) || null;
}

async function renderCalendar() {
  calendarMonthLabel.textContent = `${MONTH_NAMES[currentMonth]} ${currentYear}`;
  calendarGrid.innerHTML = "";

  const reservations = await getRoomReservations(currentRoom.id);

  const firstWeekday = new Date(currentYear, currentMonth, 1).getDay(); // 0=Sun
  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();

  for (let i = 0; i < firstWeekday; i++) {
    const empty = document.createElement("div");
    empty.className = "day-card empty";
    calendarGrid.appendChild(empty);
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const isoDate = toISODate(currentYear, currentMonth, day);
    const reservation = findReservationForDate(reservations, isoDate);

    const dayCard = document.createElement("div");
    dayCard.className = "day-card " + (reservation ? "booked" : "available");
    dayCard.textContent = day;
    dayCard.addEventListener("click", () => {
      if (reservation) {
        openDetailModal(isoDate, reservation);
      } else {
        openReserveModal(isoDate);
      }
    });
    calendarGrid.appendChild(dayCard);
  }
}

// ---------- RESERVE (GREEN DAY) ----------

function openReserveModal(isoDate) {
  activeDay = isoDate;
  reserveError.textContent = "";
  reserveForm.reset();
  reserveDateLabel.textContent = isoDate;
  reserveCheckin.value = isoDate;
  reserveCheckout.value = isoDate;
  calendarModal.classList.add("hidden");
  reserveModal.classList.remove("hidden");
}

function backToCalendarFromReserve() {
  reserveModal.classList.add("hidden");
  calendarModal.classList.remove("hidden");
}

reserveBack.addEventListener("click", backToCalendarFromReserve);
reserveCancelBtn.addEventListener("click", backToCalendarFromReserve);

reserveClose.addEventListener("click", () => {
  reserveModal.classList.add("hidden");
  currentRoom = null;
});

reserveForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  reserveError.textContent = "";

  const checkIn = reserveCheckin.value;
  const checkOut = reserveCheckout.value;

  if (checkOut < checkIn) {
    reserveError.textContent = "Çıkış tarihi giriş tarihinden önce olamaz.";
    return;
  }

  const reservations = await getRoomReservations(currentRoom.id);
  const conflict = reservations.some((r) =>
    rangesOverlapInclusive(checkIn, checkOut, r.checkIn, r.checkOut)
  );
  if (conflict) {
    reserveError.textContent = "Seçilen tarih aralığında çakışan bir rezervasyon var.";
    return;
  }

  await addDoc(collection(db, "reservations"), {
    roomId: currentRoom.id,
    guestName: reserveGuest.value.trim(),
    bookedBy: reserveBooker.value.trim(),
    reason: reserveReason.value.trim(),
    checkIn,
    checkOut,
    createdAt: new Date().toISOString(),
  });

  reserveModal.classList.add("hidden");
  calendarModal.classList.remove("hidden");
  await renderCalendar();
});

// ---------- DETAIL (RED DAY) ----------

let activeReservation = null;

function openDetailModal(isoDate, reservation) {
  activeDay = isoDate;
  activeReservation = reservation;
  detailError.textContent = "";
  detailDateLabel.textContent = isoDate;
  detailGuest.textContent = reservation.guestName;
  detailBooker.textContent = reservation.bookedBy;
  detailReason.textContent = reservation.reason;
  detailCheckin.textContent = reservation.checkIn;
  detailCheckout.textContent = reservation.checkOut;
  calendarModal.classList.add("hidden");
  detailModal.classList.remove("hidden");
}

function backToCalendarFromDetail() {
  detailModal.classList.add("hidden");
  calendarModal.classList.remove("hidden");
}

detailBack.addEventListener("click", backToCalendarFromDetail);
detailBackBtn.addEventListener("click", backToCalendarFromDetail);

detailClose.addEventListener("click", () => {
  detailModal.classList.add("hidden");
  currentRoom = null;
});

cancelReservationBtn.addEventListener("click", async () => {
  detailError.textContent = "";
  try {
    await deleteDoc(doc(db, "reservations", activeReservation.id));
    detailModal.classList.add("hidden");
    calendarModal.classList.remove("hidden");
    await renderCalendar();
  } catch (err) {
    detailError.textContent = "İptal başarısız: " + err.message;
  }
});
