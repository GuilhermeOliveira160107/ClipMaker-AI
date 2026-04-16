// 1. Elementos da Interface
const el = {
    status: document.getElementById('status'),
    video: document.getElementById('video'),
    apiKey: document.getElementById('apiKey'),
    cloudnameUser: document.getElementById('cloudnameUser'),
    uploadpresetUser: document.getElementById('uploadpresetUser'),
    button: document.getElementById('upload_widget'),
    overlay: document.getElementById('status-overlay')
};

// 2. Animações de Entrada (GSAP)
document.addEventListener('DOMContentLoaded', () => {
    lucide.createIcons();
    gsap.to(".reveal", {
        opacity: 1,
        y: 0,
        duration: 1,
        stagger: 0.2,
        ease: "expo.out"
    });
});

const app = {
    transcriptionURL: '',
    public_id: '',
    
    waitForTranscription: async () => {
        return new Promise((resolve, reject) => {
            let attempts = 0;
            const maxAttempts = 30;
            
            const poll = () => {
                if (attempts >= maxAttempts) {
                    reject(new Error('Transcription timed out'));
                    return;
                }
                
                const timestamp = `v${Date.now()}`;
                const transcriptURL = `https://res.cloudinary.com/${config.cloudName}/raw/upload/${timestamp}/${app.public_id}.transcript`;
                
                el.status.innerText = `Analisando conteúdo... (${attempts + 1}/30)`;
                
                fetch(transcriptURL)
                    .then(response => {
                        if (response.ok) {
                            app.transcriptionURL = transcriptURL;
                            console.log('Transcrição encontrada!', app.transcriptionURL);
                            resolve(true);
                        } else {
                            attempts++;
                            setTimeout(poll, 2000);
                        }
                    })
                    .catch(() => {
                        attempts++;
                        setTimeout(poll, 2000);
                    });
            };
            poll();
        });
    },

    getTranscription: async () => {
        const response = await fetch(app.transcriptionURL);
        return response.text();
    },

    getViralMoment: async () => {
        el.status.innerText = "IA identificando momentos virais...";
        const transcription = await app.getTranscription();
        const model = 'gemini-2.5-flash'; // Atualizado para versão estável
        const endpointGemini = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
        
        const prompt = `
Role: You are a professional video editor specializing in viral content.
Task: Analyze the transcription below and identify the most engaging, funny, or surprising segment.
Constraints:
1. Duration: Minimum 30 seconds, Maximum 60 seconds.
2. Format: Return ONLY the start and end string for Cloudinary. Format: so_<start_seconds>,eo_<end_seconds>
3. Examples: "so_10,eo_20" or "so_12.5,eo_45.2"
4. CRITICAL: Do not use markdown, do not use quotes, do not explain. Return ONLY the raw string.

Transcription:
${transcription}`
        
        const headers = {
            'x-goog-api-key': el.apiKey.value,
            'Content-Type': 'application/json'
        };

        const contents = [
            {
                parts: [
                    {
                        text: prompt
                    }
                ]
            }
        ]

        let attempts = 0;
        const maxAttempts = 3;
        while (attempts < maxAttempts) {
            try {
                const response = await fetch(endpointGemini, {
                    method: 'POST',
                    headers,
                    body: JSON.stringify({ contents })
                })

                if (!response.ok) {
                    throw new Error(`HTTP ${response.status}: ${response.statusText}`);
                }

                const data = await response.json()
                const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim()
                //const rawText = data.candidates[0].content.parts[0].text.trim()
                return rawText.replace(/```/g, '').replace(/json/g, "").trim()
            } catch (error) {
                attempts++;
                console.log(`Tentativa ${attempts} falhou:`, error.message);
                if (attempts >= maxAttempts) {
                    throw error;
                }
                // Espera crescente: 1s, 2s, 3s
                await new Promise(resolve => setTimeout(resolve, 1000 * attempts));
            }
        }
    }
};

const config = { 
    cloudName: '', 
    uploadPreset: '' 
};

el.button.addEventListener("click", function() {
    if(!el.apiKey.value || !el.cloudnameUser.value || !el.uploadpresetUser.value) {
        alert('Por favor, preencha as configurações de API e Cloudinary.');
        return;
    }

    config.cloudName = el.cloudnameUser.value;
    config.uploadPreset = el.uploadpresetUser.value;

    const myWidget = cloudinary.createUploadWidget(config, async (error, result) => { 
        if (!error && result && result.event === "success") { 
            myWidget.close();

            console.log('Done! Here is the video info: ', result.info);
            app.public_id = result.info.public_id;
            
            try {
                const isReady = await app.waitForTranscription();
                if (!isReady) {
                    throw new Error('Erro ao buscar transcrição')
                }

                    const viralMoment = await app.getViralMoment();
                    const viralMomentURL = `https://res.cloudinary.com/${config.cloudName}/video/upload/${viralMoment}/${app.public_id}.mp4`;
                    el.video.setAttribute('src', viralMomentURL)

                    // Transição visual para o vídeo
                    gsap.to(el.overlay, { opacity: 0, duration: 0.5, onComplete: () => {
                        el.overlay.classList.add('hidden');
                        el.video.classList.remove('hidden');
                        el.video.setAttribute('src', viralMomentURL);
                        gsap.from(el.video, { opacity: 0, scale: 0.95, duration: 0.8 });
                    }});

            } catch(err) {
                el.status.innerText = "Erro ao processar transcrição.";
            }
        }
    });

    myWidget.open();
}, false);