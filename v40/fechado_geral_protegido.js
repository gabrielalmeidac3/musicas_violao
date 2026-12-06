let auth;
let db;

async function initFirebase() {
  try {
    const response = await fetch('https://broken-silence-aaa9.2gabrielekaline.workers.dev');
    const firebaseConfig = await response.json();

    if (!firebase.apps.length) {
      firebase.initializeApp(firebaseConfig);
    }

    auth = firebase.auth();
    db = firebase.firestore();

    console.log('Firebase inicializado com configuração segura!');
  } catch (error) {
    console.error('Erro ao carregar configuração do Firebase:', error);
  }
  return true;
}

initFirebase().then(async () => {
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('logout') === '1') {
        try {
            localStorage.removeItem('vd40_cached_student');
            localStorage.removeItem('vd40_student_name');
            if (auth) await auth.signOut();
        } catch (e) {}
        urlParams.delete('logout');
        const cleanSearch = urlParams.toString();
        history.replaceState(null, '', window.location.pathname + (cleanSearch ? '?' + cleanSearch : ''));
    }

    const form = document.getElementById("loginForm");
    if (form) {
    form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const telefone = document.getElementById("telefone").value;
        const senha = document.getElementById("senha").value;
        const erroMsg = document.getElementById("erro");
        const avisoMsg = document.getElementById("aviso");
        const btnSubmit = document.getElementById("btnSubmitLogin");

        erroMsg.style.display = "none";
        if (avisoMsg) avisoMsg.style.display = "none";
        btnSubmit.disabled = true;
        btnSubmit.innerHTML = '<span>Verificando acesso...</span>';

        try {
            let cleanedTelefone = telefone.replace(/\D/g, '');
            let tel10 = cleanedTelefone;
            let tel11 = cleanedTelefone;
            if (cleanedTelefone.length === 11 && cleanedTelefone[2] === '9') {
                tel10 = cleanedTelefone.substring(0, 2) + cleanedTelefone.substring(3);
            } else if (cleanedTelefone.length === 10) {
                tel11 = cleanedTelefone.substring(0, 2) + '9' + cleanedTelefone.substring(2);
            }

            const senhaFirebase = senha + "00";
            const tentativas = [
                `${tel10}@curso.com`,
                `${tel11}@curso.com`
            ];

            let userCredential = null;
            let erroLogin = null;

            // Tenta logar via Firebase Auth
            for (const email of tentativas) {
                try {
                    userCredential = await auth.signInWithEmailAndPassword(email, senhaFirebase);
                    break;
                } catch (err) {
                    erroLogin = err;
                }
            }

            if (!userCredential) {
                if (erroLogin && (erroLogin.code === "auth/invalid-login-credentials" || erroLogin.code === "auth/wrong-password" || erroLogin.code === "auth/user-not-found")) {
                    erroMsg.textContent = "Telefone ou senha incorretos.";
                } else {
                    erroMsg.textContent = "Erro ao entrar. Tente novamente.";
                    console.error("Erro auth:", erroLogin);
                }
                erroMsg.style.display = "block";
                btnSubmit.disabled = false;
                btnSubmit.innerHTML = '<span>Entrar na Plataforma</span>';
                return;
            }

            const uid = userCredential.user.uid;
            let docSnap = await db.collection("alunos").doc(uid).get().catch(() => ({ exists: false }));
            if (!docSnap.exists) {
                docSnap = await db.collection("alunos").doc(tel10).get().catch(() => ({ exists: false }));
            }
            if (!docSnap.exists) {
                docSnap = await db.collection("alunos").doc(tel11).get().catch(() => ({ exists: false }));
            }
            if (!docSnap.exists && cleanedTelefone !== tel10 && cleanedTelefone !== tel11) {
                docSnap = await db.collection("alunos").doc(cleanedTelefone).get().catch(() => ({ exists: false }));
            }
            let aluno = null;

            if (docSnap.exists) {
                aluno = docSnap.data();
            } else {
                let alunoSnapshot = null;
                try {
                    alunoSnapshot = await db.collection("alunos").where("telefone", "==", tel10).limit(1).get();
                } catch (e) {}
                if (!alunoSnapshot || alunoSnapshot.empty) {
                    try {
                        alunoSnapshot = await db.collection("alunos").where("telefone", "==", tel11).limit(1).get();
                    } catch (e) {}
                }
                if (!alunoSnapshot || alunoSnapshot.empty) {
                    try {
                        alunoSnapshot = await db.collection("alunos").where("telefone", "==", cleanedTelefone).limit(1).get();
                    } catch (e) {}
                }

                if (alunoSnapshot && !alunoSnapshot.empty) {
                    aluno = alunoSnapshot.docs[0].data();
                }
            }

            const statusAcesso = aluno && (aluno.acesso || aluno.status);
            const isLiberado = aluno && (
                statusAcesso === "Liberado" || 
                statusAcesso === "liberado" || 
                aluno.admin === true || 
                aluno.role === "admin"
            );

            if (!aluno) {
                erroMsg.textContent = "Cadastro de aluno não encontrado.";
                erroMsg.style.display = "block";
                await auth.signOut();
                btnSubmit.disabled = false;
                btnSubmit.innerHTML = '<span>Entrar na Plataforma</span>';
                return;
            }

            if (isLiberado) {
                window.location.href = 'fechado_geral_protegido_site.html';
            } else {
                erroMsg.textContent = "Acesso bloqueado. Entre em contato com o suporte.";
                erroMsg.style.display = "block";
                await auth.signOut();
                btnSubmit.disabled = false;
                btnSubmit.innerHTML = '<span>Entrar na Plataforma</span>';
            }

        } catch (error) {
            erroMsg.textContent = "Erro ao processar o login. Tente novamente.";
            console.error("Erro geral no login:", error);
            erroMsg.style.display = "block";
            btnSubmit.disabled = false;
            btnSubmit.innerHTML = '<span>Entrar na Plataforma</span>';
            if (auth && auth.currentUser) {
                await auth.signOut();
            }
        }
    });
    }

    // Listener do botão Entrar com Google
    const btnGoogle = document.getElementById("btnGoogle");
    if (btnGoogle) {
        btnGoogle.addEventListener("click", async () => {
            const erroMsg = document.getElementById("erro");
            const avisoMsg = document.getElementById("aviso");

            if (erroMsg) erroMsg.style.display = "none";
            if (avisoMsg) avisoMsg.style.display = "none";

            if (!auth || !db) {
                if (erroMsg) {
                    erroMsg.textContent = "Serviço de login ainda carregando. Tente novamente em instantes.";
                    erroMsg.style.display = "block";
                }
                return;
            }

            const htmlOriginal = btnGoogle.innerHTML;
            btnGoogle.disabled = true;
            btnGoogle.innerHTML = '<span>Conectando com Google...</span>';

            try {
                const provider = new firebase.auth.GoogleAuthProvider();
                provider.setCustomParameters({ prompt: 'select_account' });

                const userCredential = await auth.signInWithPopup(provider);
                const user = userCredential.user;

                if (!user) {
                    btnGoogle.disabled = false;
                    btnGoogle.innerHTML = htmlOriginal;
                    return;
                }

                const uid = user.uid;
                const email = user.email || "";
                const nome = user.displayName || "Aluno";
                const foto = user.photoURL || "";

                const docRef = db.collection("alunos").doc(uid);
                const docSnap = await docRef.get();

                const iniciarMonitoramentoAprovacao = () => {
                    if (window.unsubListenerAluno) {
                        window.unsubListenerAluno();
                    }

                    window.unsubListenerAluno = docRef.onSnapshot((snapshot) => {
                        if (snapshot.exists) {
                            const dados = snapshot.data();
                            const status = dados.acesso || dados.status;

                            if (status === "Liberado" || status === "liberado" || dados.admin === true || dados.role === "admin") {
                                if (avisoMsg) {
                                    avisoMsg.style.backgroundColor = "rgba(16, 185, 129, 0.15)";
                                    avisoMsg.style.color = "#6ee7b7";
                                    avisoMsg.style.border = "1px solid rgba(16, 185, 129, 0.45)";
                                    avisoMsg.innerHTML = "🎉 <strong>Acesso liberado pelo professor!</strong><br>Entrando no curso automaticamente...";
                                    avisoMsg.style.display = "block";
                                }
                                setTimeout(() => {
                                    window.location.href = 'fechado_geral_protegido_site.html';
                                }, 1200);
                            } else if (status === "Bloqueado" || status === "bloqueado") {
                                if (erroMsg) {
                                    erroMsg.textContent = "Acesso temporariamente bloqueado para este aluno.";
                                    erroMsg.style.display = "block";
                                }
                                if (avisoMsg) avisoMsg.style.display = "none";
                                auth.signOut();
                            }
                        }
                    });
                };

                if (!docSnap.exists) {
                    await docRef.set({
                        nome: nome,
                        email: email,
                        foto: foto,
                        tipoLogin: "google",
                        acesso: "Pendente",
                        criadoEm: firebase.firestore.FieldValue.serverTimestamp()
                    });

                    if (avisoMsg) {
                        avisoMsg.style.backgroundColor = "rgba(245, 158, 11, 0.15)";
                        avisoMsg.style.color = "#fcd34d";
                        avisoMsg.style.border = "1px solid rgba(245, 158, 11, 0.45)";
                        avisoMsg.innerHTML = "⏳ <strong>Solicitação enviada com sucesso!</strong><br>Aguarde a liberação do professor Gabriel (você entrará automaticamente assim que for aprovado).";
                        avisoMsg.style.display = "block";
                    }

                    iniciarMonitoramentoAprovacao();
                    return;
                }

                const aluno = docSnap.data();
                const statusAcesso = aluno.acesso || aluno.status;

                if (statusAcesso === "Liberado" || statusAcesso === "liberado" || aluno.admin === true || aluno.role === "admin") {
                    window.location.href = 'fechado_geral_protegido_site.html';
                } else if (statusAcesso === "Pendente" || statusAcesso === "pendente") {
                    if (avisoMsg) {
                        avisoMsg.style.backgroundColor = "rgba(245, 158, 11, 0.15)";
                        avisoMsg.style.color = "#fcd34d";
                        avisoMsg.style.border = "1px solid rgba(245, 158, 11, 0.45)";
                        avisoMsg.innerHTML = "⏳ <strong>Sua solicitação está em análise.</strong><br>Aguarde a liberação do professor Gabriel (você entrará automaticamente assim que for aprovado).";
                        avisoMsg.style.display = "block";
                    }
                    iniciarMonitoramentoAprovacao();
                } else {
                    if (erroMsg) {
                        erroMsg.textContent = "Acesso temporariamente bloqueado para este aluno.";
                        erroMsg.style.display = "block";
                    }
                    await auth.signOut();
                }

            } catch (error) {
                console.error("Erro no login com Google:", error);
                if (error.code !== "auth/popup-closed-by-user" && error.code !== "auth/cancelled-popup-request") {
                    if (erroMsg) {
                        erroMsg.textContent = "Erro ao autenticar com Google. Tente novamente.";
                        erroMsg.style.display = "block";
                    }
                }
                if (auth.currentUser) {
                    await auth.signOut();
                }
            } finally {
                btnGoogle.disabled = false;
                btnGoogle.innerHTML = htmlOriginal;
            }
        });
    }
});
