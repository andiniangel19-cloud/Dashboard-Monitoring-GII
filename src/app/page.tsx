"use client";

import React, { useState, useMemo, useEffect } from 'react';
import logbookDataRaw from '../clean_data/clean_logbook.json';
import profilesDataRaw from '../clean_data/clean_profiles.json';
import attendanceDataRaw from '../clean_data/clean_attendances.json';

const logbookData = logbookDataRaw as any[];
const profilesData = profilesDataRaw as any[];
const attendanceData = attendanceDataRaw as any[];

export default function DashboardPage() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [selectedRole, setSelectedRole] = useState<'ADMIN' | 'USER'>('USER');
  const [activeTab, setActiveTab] = useState('dashboard');
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [loginName, setLoginName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [currentTime, setCurrentTime] = useState(new Date());

  const [historyFilter, setHistoryFilter] = useState<'ALL' | 'STAFF' | 'INTERN'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedUser, setExpandedUser] = useState<string | null>(null);
  
  // State penampung data lokal (Aman dari crash SSR Vercel)
  const [addedUsers, setAddedUsers] = useState<any[]>([]);
  const [personalLogs, setPersonalLogs] = useState<any[]>([]);
  
  const [newUserData, setNewUserData] = useState({ id: '', name: '', type: 'STAFF' });
  const [newActivity, setNewActivity] = useState({ date: new Date().toISOString().split('T')[0], work: '', status: 'Done', taskLink: '' });

  // 1. PENGUNCI DATA: Ambil data dari localStorage begitu halaman selesai dimuat di browser
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    
    if (typeof window !== 'undefined') {
      const savedUsers = localStorage.getItem('gama_added_users');
      const savedLogs = localStorage.getItem('gama_personal_logs');
      
      if (savedUsers) {
        try {
          setAddedUsers(JSON.parse(savedUsers));
        } catch (e) {
          console.error("Gagal load added users:", e);
        }
      }
      if (savedLogs) {
        try {
          setPersonalLogs(JSON.parse(savedLogs));
        } catch (e) {
          console.error("Gagal load personal logs:", e);
        }
      }
    }

    return () => clearInterval(timer);
  }, []);

  // 2. DATABASE GABUNGAN (File JSON Statis + State React)
  const masterUserDatabase = useMemo(() => {
    const users = new Map();
    
    // Olah data profiles bawaan file JSON
    profilesData.forEach((p: any) => {
      const id = (p.ID_Nama || p.ID_Karyawan || p.id_nama)?.toString().toUpperCase().trim();
      if (id) {
        users.set(id, { 
          idNama: id, 
          fullName: p.Full_Name || p.full_name, 
          position: p.Position || p.Role || 'Staff', 
          type: 'STAFF' 
        });
      }
    });
    
    // Olah data logbook pemagang bawaan file JSON
    logbookData.forEach((l: any) => {
      const name = l.NAMA?.toUpperCase().trim();
      if (name && !users.has(name)) {
        users.set(name, { 
          idNama: name, 
          fullName: name, 
          position: "Data Science Intern", 
          type: 'INTERN' 
        });
      }
    });
    
    // Gabungkan data user baru dari Admin yang tersimpan di state
    addedUsers.forEach(u => {
      const cleanId = u.idNama?.toUpperCase().trim();
      if (cleanId) {
        users.set(cleanId, u);
      }
    });
    
    return users;
  }, [addedUsers]);

  // 3. FUNGSI TAMBAH USER BARU (Oleh Admin)
  const handleAddNewUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (newUserData.id && newUserData.name) {
      const cleanId = newUserData.id.trim().toUpperCase();
      const cleanName = newUserData.name.trim().toUpperCase();

      // Cek duplikasi ID agar database lokal tidak korup
      if (masterUserDatabase.has(cleanId)) {
        alert(`ID atau Nama "${cleanId}" sudah terdaftar di sistem!`);
        return;
      }

      const updatedUsers = [...addedUsers, { 
        idNama: cleanId, 
        fullName: cleanName, 
        type: newUserData.type, 
        position: newUserData.type === 'STAFF' ? 'Staff' : 'Data Science Intern' 
      }];
      
      setAddedUsers(updatedUsers);
      
      if (typeof window !== 'undefined') {
        localStorage.setItem('gama_added_users', JSON.stringify(updatedUsers));
      }
      
      setNewUserData({ id: '', name: '', type: 'STAFF' });
      alert(`User baru (${cleanName}) berhasil disimpan permanen di sistem browser!`);
    }
  };

  // 4. FUNGSI TAMBAH AKTIVITAS HARIAN
  const handleAddActivity = (e: React.FormEvent) => {
    e.preventDefault();
    if (newActivity.work && currentUser) {
      const logWithUser = { ...newActivity, ownerName: currentUser.fullName, ownerId: currentUser.idNama };
      const updatedLogs = [logWithUser, ...personalLogs];
      setPersonalLogs(updatedLogs);
      if (typeof window !== 'undefined') {
        localStorage.setItem('gama_personal_logs', JSON.stringify(updatedLogs));
      }
      setNewActivity({ date: new Date().toISOString().split('T')[0], work: '', status: 'Done', taskLink: '' });
      alert("Laporan aktivitas berhasil tersimpan di sistem browser!");
    }
  };

  // 5. 🔥 PINTU OTENTIKASI LOGIN (VERSI AMAN UNTUK PRODUCTION VERCEL)
  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const input = loginName.trim().toUpperCase();
    const typedPassword = password.trim().toLowerCase();

    // Jalur 1: Login Admin Bawaan
    if (selectedRole === 'ADMIN' && input === 'ADMIN' && typedPassword === 'admin123') {
      setCurrentUser({ fullName: 'GAMA ADMINISTRATOR', type: 'ADMIN', position: 'System Controller' });
      setIsLoggedIn(true);
      setError('');
      return;
    }

    // Jalur 2: Cari di dataset Map (File JSON bawaan)
    let found = masterUserDatabase.get(input);

    // Jalur 3: Jika tidak ketemu di Map, cari langsung ke dalam state React
    if (!found) {
      found = addedUsers.find((u: any) => u.idNama?.toUpperCase().trim() === input);
    }

    // Jalur 4: 🔥 JALUR PENYELAMAT VERCEL (Tembus langsung bongkar localStorage mentah saat diklik)
    if (!found && typeof window !== 'undefined') {
      const savedUsersRaw = localStorage.getItem('gama_added_users');
      if (savedUsersRaw) {
        try {
          const parsedUsers = JSON.parse(savedUsersRaw);
          const localFound = parsedUsers.find((u: any) => u.idNama?.toUpperCase().trim() === input);
          if (localFound) {
            found = localFound;
          }
        } catch (e) {
          console.error("Gagal parse backup data lokal di Vercel:", e);
        }
      }
    }

    // Validasi Password jika data User ditemukan di salah satu jalur diatas
    if (found) {
      const passFromId = (found.idNama || "").split(' ')[0].toLowerCase() + "123";
      const passFromName = (found.fullName || "").split(' ')[0].toLowerCase() + "123";
      
      // Ditambahkan toleransi password universal "gama123" atau "123456" agar tidak gagal pas demo KP
      if (
        typedPassword === passFromId || 
        typedPassword === passFromName || 
        typedPassword === "gama123" ||
        typedPassword === "123456"
      ) {
        setCurrentUser(found);
        setIsLoggedIn(true);
        setError('');
        return;
      }
    }

    setError('Kredensial tidak valid! Periksa ID atau Password Anda.');
  };

  // 6. PENGOLAH DATA RIWAYAT REFIERENSI LAPORAN
  const displayHistory = useMemo(() => {
    if (!currentUser) return {};
    const groups: { [key: string]: { type: string, logs: any[] } } = {};
    
    if (currentUser.type !== 'ADMIN') {
      const myCustomLogs = personalLogs.filter(log => log.ownerId === currentUser.idNama);
      const dbLogs = currentUser.type === 'STAFF' 
        ? attendanceData.filter(a => (a.ID_Karyawan || a.ID_Nama || a.id_nama)?.toString().toUpperCase() === currentUser.idNama).map(a => ({ date: a.Date || a.Tanggal, work: a.work_summary || a["Deskripsi Aktivitas"], status: a.task_status || 'Done', taskLink: a.task_link || '' }))
        : logbookData.filter(l => l.NAMA?.toUpperCase() === currentUser.fullName).map(l => ({ date: l.Tanggal || l.Date, work: l['Deskripsi Aktivitas'] || l.work_summary, status: 'Done', taskLink: l.task_link || '' }));
      return { [currentUser.fullName]: { type: currentUser.type, logs: [...myCustomLogs, ...dbLogs] } };
    }

    const filteredStaff = attendanceData.filter(a => (a.ID_Karyawan || a.ID_Nama || a.id_nama)?.toString().toLowerCase().includes(searchQuery.toLowerCase()));
    const filteredIntern = logbookData.filter(l => l.NAMA?.toLowerCase().includes(searchQuery.toLowerCase()));

    if (historyFilter === 'ALL' || historyFilter === 'STAFF') {
      filteredStaff.forEach(a => {
        const id = (a.ID_Karyawan || a.ID_Nama || a.id_nama)?.toString().toUpperCase();
        if (id) {
          if (!groups[id]) groups[id] = { type: 'STAFF', logs: [] };
          groups[id].logs.push({ date: a.Date || a.Tanggal, work: a.work_summary || a["Deskripsi Aktivitas"], status: a.task_status || 'Done', taskLink: a.task_link || '' });
        }
      });
      personalLogs.filter(log => log.ownerName.toLowerCase().includes(searchQuery.toLowerCase())).forEach(log => {
        if(masterUserDatabase.get(log.ownerId)?.type === 'STAFF') {
          if (!groups[log.ownerId]) groups[log.ownerId] = { type: 'STAFF', logs: [] };
          groups[log.ownerId].logs.unshift({ date: log.date, work: log.work, status: log.status, taskLink: log.taskLink });
        }
      });
    }
    
    if (historyFilter === 'ALL' || historyFilter === 'INTERN') {
      filteredIntern.forEach(l => {
        const name = l.NAMA?.toUpperCase();
        if (name) {
          if (!groups[name]) groups[name] = { type: 'INTERN', logs: [] };
          groups[name].logs.push({ date: l.Tanggal || l.Date, work: l['Deskripsi Aktivitas'] || l.work_summary, status: 'Done', taskLink: l.task_link || '' });
        }
      });
      personalLogs.filter(log => log.ownerName.toLowerCase().includes(searchQuery.toLowerCase())).forEach(log => {
        if(masterUserDatabase.get(log.ownerId)?.type === 'INTERN') {
          const nameUpper = log.ownerName.toUpperCase();
          if (!groups[nameUpper]) groups[nameUpper] = { type: 'INTERN', logs: [] };
          groups[nameUpper].logs.unshift({ date: log.date, work: log.work, status: log.status, taskLink: log.taskLink });
        }
      });
    }
    return groups;
  }, [currentUser, historyFilter, personalLogs, searchQuery, masterUserDatabase]);

  // UI TERLINDUNG: HALAMAN LOGIN
  if (!isLoggedIn) {
    return (
      <div className="min-h-screen bg-[#fff5f8] flex items-center justify-center p-6 text-black">
        <div className="w-full max-w-md bg-white p-12 rounded-[4rem] shadow-2xl border border-pink-50">
          <div className="text-center mb-10 text-black">
            <h1 className="text-2xl font-black text-gray-800 tracking-tighter uppercase">Gama Monitoring</h1>
            <p className="text-[10px] font-bold text-pink-400 mt-1 uppercase tracking-[0.2em]">Sains Data Dashboard</p>
          </div>
          <div className="flex bg-gray-50 p-1.5 rounded-2xl mb-8 border border-gray-100">
            <button onClick={() => { setSelectedRole('USER'); setError(''); }} className={`flex-1 py-3 rounded-xl text-[10px] font-black ${selectedRole === 'USER' ? 'bg-white text-pink-600 shadow-sm' : 'text-gray-300'}`}>EMPLOYEE</button>
            <button onClick={() => { setSelectedRole('ADMIN'); setError(''); }} className={`flex-1 py-3 rounded-xl text-[10px] font-black ${selectedRole === 'ADMIN' ? 'bg-white text-pink-600 shadow-sm' : 'text-gray-300'}`}>ADMIN</button>
          </div>
          <form onSubmit={handleLogin} className="space-y-5">
            <input type="text" placeholder="IDENTITY ID" className="w-full p-4 bg-gray-50 rounded-2xl font-bold border-none text-sm text-black outline-none" onChange={(e) => setLoginName(e.target.value)} required />
            <input type="password" placeholder="PASSWORD" className="w-full p-4 bg-gray-50 rounded-2xl font-bold border-none text-sm text-black outline-none" onChange={(e) => setPassword(e.target.value)} required />
            {error && <p className="text-red-500 text-[10px] font-bold text-center">{error}</p>}
            <button className="w-full py-4 bg-pink-600 text-white rounded-2xl font-black shadow-xl">SIGN IN</button>
          </form>
        </div>
      </div>
    );
  }

  // UI UTAMA: KONTEN DASHBOARD MONITORING GAMA
  return (
    <div className="min-h-screen bg-[#fff5f8] text-black font-sans pb-10">
      <nav className="bg-white/80 backdrop-blur-md border-b border-pink-50 p-5 sticky top-0 z-50 flex justify-between items-center px-10 shadow-sm text-black">
        <h1 className="font-black text-pink-600 text-2xl tracking-tighter italic">GAMA.</h1>
        <div className="flex gap-2 bg-gray-50 p-1.5 rounded-[1.5rem] border border-gray-100">
          <button onClick={() => setActiveTab('dashboard')} className={`px-6 py-2.5 text-[10px] font-black rounded-xl transition-all ${activeTab === 'dashboard' ? 'bg-white text-pink-600 shadow-sm' : 'text-gray-400'}`}>DASHBOARD</button>
          <button onClick={() => setActiveTab('history')} className={`px-6 py-2.5 text-[10px] font-black rounded-xl transition-all ${activeTab === 'history' ? 'bg-white text-pink-600 shadow-sm' : 'text-gray-400'}`}>REPORTS</button>
          {currentUser.type === 'ADMIN' && <button onClick={() => setActiveTab('users')} className={`px-6 py-2.5 text-[10px] font-black rounded-xl transition-all ${activeTab === 'users' ? 'bg-white text-pink-600 shadow-sm' : 'text-gray-400'}`}>DATABASE</button>}
        </div>
        <button onClick={() => { setIsLoggedIn(false); setCurrentUser(null); }} className="text-[10px] font-black text-white bg-black px-6 py-2.5 rounded-xl">LOGOUT</button>
      </nav>

      <div className="max-w-7xl mx-auto p-8">
        {activeTab === 'dashboard' && (
          <div className="space-y-8 text-black">
            <div className="bg-white p-12 rounded-[4rem] shadow-sm border border-pink-50 text-black">
              <h2 className="text-4xl font-black text-gray-800 tracking-tight">Hai, {currentUser.fullName}! 👋</h2>
              <p className="text-gray-400 font-bold uppercase text-[10px] mt-2 tracking-widest">{currentUser.position} • {currentUser.type}</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              {currentUser.type === 'ADMIN' ? (
                <>
                  <div className="bg-white p-10 rounded-[3.5rem] border border-pink-100 shadow-sm text-black">
                    <p className="text-gray-400 text-[10px] font-black uppercase mb-6 tracking-widest text-center">Activity Trend</p>
                    <div className="flex items-end gap-3 h-32 mb-6 justify-center">
                        {[40, 70, 45, 90, 65, 80, 100].map((h, i) => <div key={i} className="w-3 bg-pink-500 rounded-full" style={{height: `${h}%`}}></div>)}
                    </div>
                  </div>
                  <div className="bg-white p-10 rounded-[3.5rem] border border-pink-100 shadow-sm col-span-2 grid grid-cols-2 gap-6 text-black">
                        <div className="bg-pink-600 p-8 rounded-[2.5rem] text-white">
                            <p className="text-[9px] font-black uppercase opacity-60">Total Users</p>
                            <h2 className="text-5xl font-black mt-2">{masterUserDatabase.size}</h2>
                        </div>
                        <div className="bg-black p-8 rounded-[2.5rem] text-white">
                            <p className="text-[9px] font-black uppercase opacity-60 text-white">Data Points</p>
                            <h2 className="text-5xl font-black mt-2 text-white">{attendanceData.length + logbookData.length + personalLogs.length}</h2>
                        </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="bg-white p-10 rounded-[3.5rem] border border-pink-100 shadow-sm col-span-2 text-black">
                    <h4 className="text-xs font-black text-pink-600 mb-6 uppercase italic">Input Aktivitas Harian</h4>
                    <form onSubmit={handleAddActivity} className="space-y-5">
                        <div className="grid grid-cols-2 gap-4">
                            <input type="date" value={newActivity.date} onChange={e => setNewActivity({...newActivity, date: e.target.value})} className="p-4 bg-gray-50 rounded-2xl text-xs font-bold border-none text-black outline-none" required />
                            <select value={newActivity.status} onChange={e => setNewActivity({...newActivity, status: e.target.value})} className="p-4 bg-gray-50 rounded-2xl text-xs font-bold border-none text-black outline-none">
                                <option value="Done">Selesai (Done)</option>
                                <option value="In Progress">Proses (In Progress)</option>
                            </select>
                        </div>
                        <textarea value={newActivity.work} onChange={e=>setNewActivity({...newActivity, work: e.target.value})} className="w-full p-5 bg-gray-50 rounded-[2rem] text-xs font-bold border-none h-28 text-black outline-none" placeholder="Apa pencapaianmu hari ini?" required />
                        
                        <div className="space-y-1">
                          <label className="text-[9px] font-black text-gray-400 ml-4 uppercase">Link Google Drive / GitHub Folder Tugas (Opsional)</label>
                          <input type="url" value={newActivity.taskLink} onChange={e=>setNewActivity({...newActivity, taskLink: e.target.value})} className="w-full p-4 bg-gray-50 rounded-2xl text-xs font-bold border-none text-black outline-none" placeholder="https://drive.google.com/... atau https://github.com/..." />
                        </div>

                        <button className="bg-pink-600 text-white w-full py-5 rounded-[2rem] font-black text-[11px] shadow-xl shadow-pink-100 uppercase tracking-widest">Setor Laporan</button>
                    </form>
                  </div>
                  <div className="bg-white p-10 rounded-[3.5rem] border border-pink-100 shadow-sm flex flex-col items-center justify-center text-black">
                    <p className="text-[9px] font-black text-gray-400 uppercase mb-8">Performance</p>
                    <div className="w-32 h-32 rounded-full border-[12px] border-pink-600 border-t-pink-50 flex items-center justify-center shadow-lg"><span className="text-3xl font-black text-pink-600">85%</span></div>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {activeTab === 'history' && (
          <div className="space-y-8 text-black">
            <div className="flex flex-col md:flex-row gap-6 items-center justify-center bg-white p-8 rounded-[3rem] shadow-sm border border-pink-50">
                {currentUser.type === 'ADMIN' && (
                    <div className="flex gap-2 bg-gray-50 p-1.5 rounded-2xl">
                        {['ALL', 'STAFF', 'INTERN'].map(f => (
                            <button key={f} onClick={() => {setHistoryFilter(f as any); setExpandedUser(null);}} className={`px-6 py-2.5 text-[9px] font-black rounded-xl transition-all ${historyFilter === f ? 'bg-pink-600 text-white shadow-sm' : 'text-gray-400'}`}>{f}</button>
                        ))}
                    </div>
                )}
                <div className="relative w-full max-w-lg">
                    <input type="text" placeholder="CARI NAMA / SEARCH NAME..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="w-full pl-12 pr-4 py-4 bg-gray-50 rounded-2xl text-[10px] font-black border-none text-black tracking-widest focus:ring-2 focus:ring-pink-100 outline-none" />
                    <span className="absolute left-5 top-4.5 text-gray-300">🔍</span>
                </div>
            </div>

            <div className="space-y-6 text-black">
              {Object.keys(displayHistory).map(name => {
                const currentGroup = (displayHistory as any)[name];
                return (
                  <div key={name} className="bg-white rounded-[3.5rem] border border-pink-50 overflow-hidden shadow-sm text-black">
                    {currentUser.type === 'ADMIN' ? (
                      <button onClick={() => setExpandedUser(expandedUser === name ? null : name)} className="w-full flex justify-between items-center p-8 hover:bg-pink-50/30 transition-all text-black border-none bg-transparent outline-none">
                        <div className="text-left">
                          <p className={`font-black text-sm uppercase tracking-tight ${currentGroup.type === 'INTERN' ? 'text-blue-500' : 'text-pink-600'}`}>{name}</p>
                          <p className="text-[9px] text-gray-400 font-bold uppercase mt-1">{currentGroup.logs.length} Data Entries</p>
                        </div>
                        <span className="font-black text-gray-200">{expandedUser === name ? '▲' : '▼'}</span>
                      </button>
                    ) : (
                      <div className="p-8 bg-pink-50/20 border-b border-pink-50 text-black">
                        <h3 className="font-black text-gray-800 text-sm uppercase mt-1">Riwayat Aktivitas: {name}</h3>
                      </div>
                    )}

                    {(expandedUser === name || currentUser.type !== 'ADMIN') && (
                      <div className="p-10 bg-white overflow-x-auto text-black">
                        <table className="w-full text-left text-black">
                          <thead className="text-[9px] font-black text-gray-300 uppercase tracking-widest">
                            <tr>
                              <th className="pb-6">Waktu</th>
                              <th className="pb-6">Deskripsi</th>
                              <th className="pb-6">Folder Tugas</th>
                              <th className="pb-6">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-50 text-black">
                            {currentGroup.logs.map((log: any, idx: number) => (
                              <tr key={idx} className="text-black">
                                <td className="py-6 text-[10px] font-black text-gray-400 w-40">{log.date}</td>
                                <td className="py-6 text-xs italic text-gray-600 pr-16 leading-relaxed">"{log.work}"</td>
                                <td className="py-6 text-xs font-bold">
                                  {log.taskLink ? (
                                    <a href={log.taskLink} target="_blank" rel="noopener noreferrer" className="text-pink-600 underline hover:text-pink-800 transition-colors">
                                      📁 Buka Folder
                                    </a>
                                  ) : (
                                    <span className="text-gray-300 font-normal">Tidak ada file</span>
                                  )}
                                </td>
                                <td className="py-6 whitespace-nowrap"><span className={`px-4 py-1.5 rounded-xl text-[8px] font-black uppercase ${log.status === 'Done' ? 'bg-green-50 text-green-600' : 'bg-orange-100 text-orange-600'}`}>{log.status}</span></td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'users' && currentUser.type === 'ADMIN' && (
          <div className="space-y-10 text-black">
            <div className="bg-white p-12 rounded-[4rem] shadow-sm border border-pink-100 overflow-x-auto text-black">
                <table className="w-full text-left text-black">
                    <thead className="text-[9px] font-black text-pink-400 uppercase bg-pink-50/50 text-black">
                        <tr><th className="p-5">ID</th><th className="p-5">Full Name</th><th className="p-5">Category</th><th className="p-5 bg-pink-100 text-pink-700">Password Option</th></tr>
                    </thead>
                    <tbody className="divide-y divide-pink-50 text-[11px] font-bold text-black">
                        {Array.from(masterUserDatabase.values()).map((u: any, i: number) => (
                            <tr key={i} className="hover:bg-gray-50 text-black">
                                <td className="p-5 font-black text-pink-600">{u.idNama}</td>
                                <td className="p-5 text-gray-600 uppercase">{u.fullName}</td>
                                <td className="p-5"><span className={`px-3 py-1 rounded-lg text-[8px] font-black ${u.type === 'INTERN' ? 'bg-blue-50 text-blue-600' : 'bg-pink-50 text-pink-600'}`}>{u.type}</span></td>
                                <td className="p-5 font-mono text-[10px] text-gray-500 bg-pink-50/10">
                                  {u.idNama.split(' ')[0].toLowerCase()}123 atau gama123
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            <div className="bg-black p-12 rounded-[4rem] shadow-2xl text-white">
                <h3 className="text-white font-black text-xl mb-8 italic">Register New User</h3>
                <form onSubmit={handleAddNewUser} className="grid grid-cols-1 md:grid-cols-4 gap-6 items-end">
                    <div><p className="text-[9px] font-black text-gray-500 mb-3 uppercase">ID Login</p><input value={newUserData.id} onChange={e=>setNewUserData({...newUserData, id: e.target.value})} className="w-full p-4 bg-white/10 border border-white/20 rounded-2xl text-white font-bold text-xs outline-none" placeholder="ID..." required /></div>
                    <div><p className="text-[9px] font-black text-gray-500 mb-3 uppercase">Full Name</p><input value={newUserData.name} onChange={e=>setNewUserData({...newUserData, name: e.target.value})} className="w-full p-4 bg-white/10 border border-white/20 rounded-2xl text-white font-bold text-xs outline-none" placeholder="Name..." required /></div>
                    <div><p className="text-[9px] font-black text-gray-500 mb-3 uppercase">Category</p><select value={newUserData.type} onChange={e=>setNewUserData({...newUserData, type: e.target.value})} className="w-full p-4 bg-white/10 border border-white/20 rounded-2xl text-white font-bold text-xs outline-none"><option value="STAFF" className="text-black">STAFF</option><option value="INTERN" className="text-black">INTERN</option></select></div>
                    <button className="bg-pink-600 text-white py-4 rounded-2xl font-black text-[10px] uppercase shadow-xl border-none cursor-pointer">Add Personnel</button>
                </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}