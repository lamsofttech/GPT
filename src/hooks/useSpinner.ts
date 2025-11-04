import { useEffect, useState } from "react";


export function useSpinner(analyzing: boolean) {
    const [connectedText, setConnectedText] = useState("Connected");
    const [statusColor, setStatusColor] = useState("#28A745");
    const [spinPct, setSpinPct] = useState(0);
    const [slotIcons, setSlotIcons] = useState(["🎓", "🎯", "📊"]);


    useEffect(() => {
        if (!analyzing) return;
        setConnectedText("Analyzing…");
        setStatusColor("#F59E0B");
        const iconPool = ["🎓", "🧠", "📊", "🧮", "💡", "🔐", "📈", "🛠️", "🧪", "🌍", "🎯"];
        const slotTimer = setInterval(() => {
            setSlotIcons([
                iconPool[Math.floor(Math.random() * iconPool.length)],
                iconPool[Math.floor(Math.random() * iconPool.length)],
                iconPool[Math.floor(Math.random() * iconPool.length)],
            ]);
        }, 100);
        const pctTimer = setInterval(() => {
            setSpinPct((p) => Math.min(99, p + Math.floor(Math.random() * 8) + 1));
        }, 180);
        return () => {
            clearInterval(slotTimer);
            clearInterval(pctTimer);
            setSpinPct(100);
            setConnectedText("Connected");
            setStatusColor("#28A745");
        };
    }, [analyzing]);


    return { connectedText, statusColor, spinPct, setSpinPct, slotIcons, setSlotIcons } as const;
}