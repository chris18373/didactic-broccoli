// server.js

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
// Render usa la variable de entorno PORT para decirnos en qué puerto escuchar.
const port = process.env.PORT || 3000;
const server = http.createServer(app);

// Configuración de Socket.IO para trabajar con CORS (necesario en un entorno de hosting como Render)
const io = new Server(server, {
    cors: {
        origin: "*", // Permite conexiones desde cualquier origen (ajustar si es necesario)
        methods: ["GET", "POST"]
    }
});

// Almacena los usuarios activos y sus nombres
const usuariosActivos = {}; // { socket.id: nombreUsuario }

// Servir archivos estáticos (como index.html)
app.use(express.static('public'));

app.get('/', (req, res) => {
    res.sendFile(__dirname + '/public/index.html');
});

io.on('connection', (socket) => {
    console.log(`🔌 Usuario conectado: ${socket.id}`);

    // --- 1. Asignar ID al usuario al conectarse ---
    // En una aplicación real, se pediría el nombre del usuario, aquí usamos el socket.id
    const nombreUsuario = `Usuario-${Math.floor(Math.random() * 1000)}`;
    usuariosActivos[socket.id] = nombreUsuario;
    
    // Notificar al nuevo usuario su ID/Nombre y a todos sobre la actualización
    socket.emit('mi_id', { id: socket.id, nombre: nombreUsuario });
    io.emit('usuarios_activos', usuariosActivos);

    // --- 2. Manejar la solicitud de chat privado ---
    socket.on('solicitar_chat', (idDestino) => {
        const salaID = [socket.id, idDestino].sort().join('-'); // Crea un ID de sala consistente
        
        // El usuario solicitante se une a la sala
        socket.join(salaID);
        
        // Notifica al destino para que también se una
        io.to(idDestino).emit('invitacion_chat', {
            salaID: salaID,
            nombreEmisor: usuariosActivos[socket.id],
            idEmisor: socket.id
        });

        // Notifica al emisor que la sala ha sido creada
        socket.emit('sala_creada', salaID);
        console.log(`💬 Sala creada: ${salaID} entre ${usuariosActivos[socket.id]} y ${usuariosActivos[idDestino]}`);
    });

    // --- 3. Unirse a una sala (desde la invitación) ---
    socket.on('unirse_a_sala', (salaID) => {
        socket.join(salaID);
        console.log(`🤝 ${usuariosActivos[socket.id]} se unió a la sala: ${salaID}`);
    });

    // --- 4. Reenvío del mensaje Morse a la sala privada ---
    socket.on('enviar_mensaje_morse', (data) => {
        // data = { salaID, morse, texto }
        const { salaID, morse, texto } = data;
        const nombreEmisor = usuariosActivos[socket.id];
        
        // Reenvía el mensaje solo a los usuarios en esa sala
        io.to(salaID).emit('mensaje_privado', {
            emisorID: socket.id,
            nombre: nombreEmisor,
            morse: morse,
            texto: texto,
            timestamp: new Date().toLocaleTimeString()
        });
        console.log(`[${salaID}] ${nombreEmisor}: ${texto}`);
    });

    // --- 5. Manejar la desconexión ---
    socket.on('disconnect', () => {
        console.log(`🚫 Usuario desconectado: ${socket.id}`);
        delete usuariosActivos[socket.id];
        io.emit('usuarios_activos', usuariosActivos); // Notifica a todos la lista actualizada
    });
});

server.listen(port, () => {
    console.log(`🚀 Servidor escuchando en el puerto ${port}`);
});
