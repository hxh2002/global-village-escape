/**
 * Socket.IO服务器 - 多人游戏后端
 * 处理4vs1房间匹配和状态同步
 */
import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

// 游戏房间数据结构
const rooms = new Map();

// 玩家连接
io.on('connection', (socket) => {
  console.log(`玩家连接: ${socket.id}`);

  // 加入房间
  socket.on('join-room', (data) => {
    const { roomId, username, role } = data;

    if (!rooms.has(roomId)) {
      rooms.set(roomId, {
        id: roomId,
        players: new Map(),
        custodian: null,
        gameState: 'waiting', // waiting, playing, ended
        truthFragments: 0
      });
    }

    const room = rooms.get(roomId);

    // 检查房间是否已满（4平民+1守护者）
    if (role === 'custodian') {
      if (room.custodian) {
        socket.emit('join-failed', { reason: '守护者位置已被占用' });
        return;
      }
      room.custodian = socket.id;
    } else {
      if (room.players.size >= 4) {
        socket.emit('join-failed', { reason: '平民位置已满' });
        return;
      }
    }

    // 添加玩家到房间
    room.players.set(socket.id, {
      id: socket.id,
      username,
      role,
      position: { x: Math.random() * 20 - 10, y: 0, z: Math.random() * 20 - 10 },
      rotation: 0,
      cognitiveState: { indoctrination: 50, lucidity: 50 }
    });

    socket.join(roomId);
    socket.emit('join-success', { roomId, players: Array.from(room.players.values()) });
    socket.to(roomId).emit('player-joined', room.players.get(socket.id));

    console.log(`${username} (${role}) 加入房间 ${roomId}`);
  });

  // 玩家移动
  socket.on('player-move', (data) => {
    const { roomId, position, rotation } = data;
    const room = rooms.get(roomId);

    if (room && room.players.has(socket.id)) {
      const player = room.players.get(socket.id);
      player.position = position;
      player.rotation = rotation;

      // 广播给房间内其他玩家
      socket.to(roomId).emit('player-moved', {
        id: socket.id,
        position,
        rotation
      });
    }
  });

  // 收集真相碎片
  socket.on('collect-truth', (data) => {
    const { roomId, fragmentId } = data;
    const room = rooms.get(roomId);

    if (room) {
      room.truthFragments++;
      io.to(roomId).emit('truth-collected', {
        fragmentId,
        total: room.truthFragments,
        collector: socket.id
      });

      // 检查胜利条件
      if (room.truthFragments >= 5) {
        io.to(roomId).emit('game-end', {
          winner: 'civilians',
          reason: '平民收集了所有真相碎片'
        });
        room.gameState = 'ended';
      }
    }
  });

  // 守护者捕获平民
  socket.on('capture-civilian', (data) => {
    const { roomId, targetId } = data;
    const room = rooms.get(roomId);

    if (room && socket.id === room.custodian) {
      const target = room.players.get(targetId);
      if (target && target.role === 'civilian') {
        target.captured = true;
        io.to(roomId).emit('player-captured', { targetId });

        // 检查失败条件
        const activeCivilians = Array.from(room.players.values())
          .filter(p => p.role === 'civilian' && !p.captured);

        if (activeCivilians.length <= 1) {
          io.to(roomId).emit('game-end', {
            winner: 'custodian',
            reason: '守护者捕获了足够多的平民'
          });
          room.gameState = 'ended';
        }
      }
    }
  });

  // 玩家断开连接
  socket.on('disconnect', () => {
    console.log(`玩家断开: ${socket.id}`);

    // 从所有房间中移除该玩家
    rooms.forEach((room, roomId) => {
      if (room.players.has(socket.id)) {
        room.players.delete(socket.id);

        if (room.custodian === socket.id) {
          room.custodian = null;
        }

        io.to(roomId).emit('player-left', { id: socket.id });

        // 如果房间为空，删除房间
        if (room.players.size === 0) {
          rooms.delete(roomId);
          console.log(`房间 ${roomId} 已删除`);
        }
      }
    });
  });
});

const PORT = process.env.PORT || 3001;

httpServer.listen(PORT, () => {
  console.log(`🎮 游戏服务器运行在端口 ${PORT}`);
  console.log(`📡 Socket.IO服务已启动`);
});
