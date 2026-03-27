// Database Utama (Tersimpan di Browser)
let fs = JSON.parse(localStorage.getItem('ls_ziver_db')) || [
    { id: 'root', name: 'Home', type: 'folder', parent: null, content: '' }
];

let currentFolderId = 'root';
let currentMode = ''; 
let editingId = null; // Menentukan apakah sedang edit atau tambah baru
let zipTargetId = null;

// --- PENYIMPANAN ---
function saveData() {
    localStorage.setItem('ls_ziver_db', JSON.stringify(fs));
}

// --- FORMAT UKURAN ---
function formatSize(bytes) {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

function calculateFolderSize(folderId) {
    return fs.filter(f => f.parent === folderId)
             .reduce((acc, curr) => acc + (curr.content ? curr.content.length : 0), 0);
}

// --- NAVIGASI ---
function enterFolder(id) { currentFolderId = id; render(); }
function goBack() {
    const current = fs.find(f => f.id === currentFolderId);
    if (current && current.parent) { currentFolderId = current.parent; render(); }
}

// --- RENDER TAMPILAN ---
function render() {
    const fileList = document.getElementById('fileList');
    fileList.innerHTML = '';
    
    const currentFolder = fs.find(f => f.id === currentFolderId);
    document.getElementById('backBtn').classList.toggle('hidden', currentFolderId === 'root');
    document.getElementById('currentPath').innerText = `/${currentFolder.name}`;

    const items = fs.filter(f => f.parent === currentFolderId);

    items.forEach(item => {
        const div = document.createElement('div');
        div.className = 'item-card';
        
        let icon = item.type === 'folder' ? '📁' : (item.type === 'zip' ? '📦' : '📄');
        let sizeVal = item.type === 'folder' ? calculateFolderSize(item.id) : (item.content ? item.content.length : 0);

        div.innerHTML = `
            <div class="item-info">
                <span style="font-weight:bold; color: #ff66b2;">${icon} ${item.name}</span>
                <span class="item-size">${formatSize(sizeVal)} ${item.password ? '🔑' : ''}</span>
            </div>
            <div class="item-actions">
                ${item.type === 'folder' ? `<button onclick="enterFolder('${item.id}')">Buka</button>` : ''}
                <button onclick="openEdit('${item.id}')">Edit</button>
                ${(currentFolderId === 'root' && item.type === 'folder') ? `<button onclick="openZipPop('${item.id}')">Zip</button>` : ''}
                ${(currentFolderId === 'root') ? `<button onclick="handleDownloadRequest('${item.id}')">Unduh</button>` : ''}
                <button onclick="deleteItem('${item.id}')" style="color:red; border-color:red;">X</button>
            </div>
        `;
        fileList.appendChild(div);
    });
}

// --- MODAL TAMBAH & EDIT ---
function openModal(mode) {
    editingId = null; // Tandai bahwa ini "Tambah Baru"
    currentMode = mode;
    document.getElementById('customModal').style.display = 'flex';
    document.getElementById('modalTitle').innerText = "Tambah " + mode;
    document.getElementById('itemName').value = "";
    document.getElementById('fileContent').value = "";
    document.getElementById('fileContent').classList.toggle('hidden', mode !== 'file');
}

function openEdit(id) {
    editingId = id; // Tandai ID mana yang akan diubah
    const item = fs.find(f => f.id === id);
    document.getElementById('customModal').style.display = 'flex';
    document.getElementById('modalTitle').innerText = "Edit " + item.type;
    document.getElementById('itemName').value = item.name;
    
    if (item.type === 'file') {
        document.getElementById('fileContent').classList.remove('hidden');
        document.getElementById('fileContent').value = item.content || "";
    } else {
        document.getElementById('fileContent').classList.add('hidden');
    }
}

document.getElementById('confirmBtn').onclick = function() {
    const nameInput = document.getElementById('itemName').value || "Tanpa Nama";
    const contentInput = document.getElementById('fileContent').value;

    if (editingId) {
        // Logika Update (EDIT)
        const item = fs.find(f => f.id === editingId);
        item.name = nameInput;
        if (item.type === 'file') item.content = contentInput;
    } else {
        // Logika Simpan Baru (TAMBAH)
        fs.push({
            id: 'id_' + Date.now(),
            name: nameInput,
            type: currentMode,
            parent: currentFolderId,
            content: currentMode === 'file' ? contentInput : ""
        });
    }

    saveData(); closeModal(); render();
};

// --- LOGIKA ZIP & AUTO REPLACE ---
function openZipPop(id) {
    zipTargetId = id;
    document.getElementById('zipModal').style.display = 'flex';
    document.getElementById('zipPassInput').value = "";
}

async function startZipProcess() {
    const folder = fs.find(f => f.id === zipTargetId);
    const pass = document.getElementById('zipPassInput').value;
    const children = fs.filter(f => f.parent === folder.id);
    
    if (children.length === 0) return alert("Folder kosong tidak bisa di-zip!");

    const zip = new JSZip();
    children.forEach(c => zip.file(c.name + ".txt", c.content));
    const blob = await zip.generateAsync({ type: "blob" });

    // Ubah blob ke DataURL agar bisa disimpan di localStorage
    const reader = new FileReader();
    reader.onloadend = function() {
        fs.push({
            id: 'zip_' + Date.now(),
            name: folder.name + ".zip",
            type: 'zip',
            parent: 'root',
            content: reader.result,
            password: pass || null
        });

        // Hapus Sumber
        fs = fs.filter(f => f.id !== folder.id && f.parent !== folder.id);
        
        saveData(); closeZipModal(); render();
        alert("Arsip berhasil dibuat! Cek di beranda.");
    };
    reader.readAsDataURL(blob);
}

// --- UNDUH & PASSWORD ---
function handleDownloadRequest(id) {
    const item = fs.find(f => f.id === id);
    if (item.type === 'zip' && item.password) {
        document.getElementById('unlockModal').style.display = 'flex';
        document.getElementById('unlockPassInput').value = "";
        document.getElementById('confirmUnlockBtn').onclick = () => {
            if (document.getElementById('unlockPassInput').value === item.password) {
                triggerActualDownload(item);
                closeUnlockModal();
            } else { alert("Sandi Salah!"); }
        };
    } else {
        triggerActualDownload(item);
    }
}

function triggerActualDownload(item) {
    if (item.type === 'file') {
        saveAs(new Blob([item.content], { type: "text/plain" }), item.name + ".txt");
    } else {
        fetch(item.content).then(res => res.blob()).then(blob => saveAs(blob, item.name));
    }
}

// --- UNGGAH FILE ---
function triggerUpload() { document.getElementById('fileInput').click(); }
function handleUpload(input) {
    const file = input.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
        fs.push({ id: 'id_'+Date.now(), name: file.name, type: 'file', parent: currentFolderId, content: e.target.result });
        saveData(); render();
    };
    reader.readAsText(file);
}

// --- HAPUS ---
function deleteItem(id) {
    if (confirm("Hapus item ini?")) {
        fs = fs.filter(f => f.id !== id && f.parent !== id);
        saveData(); render();
    }
}

// --- CLOSING MODALS ---
function closeModal() { document.getElementById('customModal').style.display = 'none'; }
function closeZipModal() { document.getElementById('zipModal').style.display = 'none'; }
function closeUnlockModal() { document.getElementById('unlockModal').style.display = 'none'; }
document.getElementById('confirmZipBtn').onclick = startZipProcess;

// Jalankan Awal
render();
