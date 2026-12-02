import fs from 'fs';
import path from 'path';
import { MongoClient, type Collection, type Db } from 'mongodb';
import type { Ticket, UserProfile, UserRole } from '../src/types/helpdesk.js';
import { generateSeedData, type StoredUser } from './seed.js';

interface LocalDbPayload {
  users: StoredUser[];
  tickets: Ticket[];
  nextTicketNumber: number;
}

export interface TicketFilterParams {
  search?: string;
  status?: string;
  priority?: string;
  category?: string;
  assigneeId?: string;
  escalationTier?: string;
  page?: number;
  limit?: number;
}

export class HelpDeskStore {
  private storageEngine: 'mongodb' | 'local-json' = 'local-json';
  private mongoClient: MongoClient | null = null;
  private mongoDb: Db | null = null;
  private usersCol: Collection<StoredUser> | null = null;
  private ticketsCol: Collection<Ticket> | null = null;
  private localData: LocalDbPayload | null = null;
  private localFilePath: string;

  constructor() {
    this.localFilePath = path.resolve(process.cwd(), 'data', 'helpdesk-db.json');
  }

  async init(): Promise<void> {
    const mongoUri = process.env.MONGODB_URI?.trim();
    if (mongoUri) {
      try {
        this.mongoClient = new MongoClient(mongoUri, {
          serverSelectionTimeoutMS: 5000,
        });
        await this.mongoClient.connect();
        this.mongoDb = this.mongoClient.db('opsdesk_helpdesk');
        this.usersCol = this.mongoDb.collection<StoredUser>('users');
        this.ticketsCol = this.mongoDb.collection<Ticket>('tickets');

        await this.usersCol.createIndex({ id: 1 }, { unique: true });
        await this.usersCol.createIndex({ email: 1 }, { unique: true });
        await this.ticketsCol.createIndex({ id: 1 }, { unique: true });
        await this.ticketsCol.createIndex({ ticketNumber: 1 }, { unique: true });
        await this.ticketsCol.createIndex({ status: 1, priority: 1, category: 1 });

        const existingCount = await this.ticketsCol.countDocuments();
        if (existingCount === 0) {
          const seed = generateSeedData();
          await this.usersCol.insertMany(seed.users);
          await this.ticketsCol.insertMany(seed.tickets);
        }

        this.storageEngine = 'mongodb';
        console.log('[OpsDesk DB] Connected to MongoDB');
        return;
      } catch (err) {
        console.warn('[OpsDesk DB] MongoDB connection unavailable, falling back to local JSON store:', (err as Error).message);
        this.mongoClient = null;
        this.mongoDb = null;
        this.usersCol = null;
        this.ticketsCol = null;
      }
    }

    this.storageEngine = 'local-json';
    const dataDir = path.dirname(this.localFilePath);
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }

    if (fs.existsSync(this.localFilePath)) {
      try {
        const raw = fs.readFileSync(this.localFilePath, 'utf-8');
        const parsed = JSON.parse(raw) as LocalDbPayload;
        if (Array.isArray(parsed.tickets) && Array.isArray(parsed.users) && parsed.tickets.length > 0) {
          this.localData = parsed;
          return;
        }
      } catch {
        // Re-seed if corrupted
      }
    }

    const seed = generateSeedData();
    this.localData = {
      users: seed.users,
      tickets: seed.tickets,
      nextTicketNumber: 1001 + seed.tickets.length,
    };
    this.flushLocal();
  }

  private flushLocal(): void {
    if (!this.localData) return;
    const tmpPath = `${this.localFilePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(this.localData, null, 2), 'utf-8');
    fs.renameSync(tmpPath, this.localFilePath);
  }

  getStorageEngine(): 'mongodb' | 'local-json' {
    return this.storageEngine;
  }

  // ---- Users & RBAC ----

  async getAllUsers(): Promise<StoredUser[]> {
    if (this.storageEngine === 'mongodb' && this.usersCol) {
      return this.usersCol.find({}, { projection: { _id: 0 } }).toArray();
    }
    return [...(this.localData?.users || [])];
  }

  async findUserByEmail(email: string): Promise<StoredUser | null> {
    const normalized = email.trim().toLowerCase();
    if (this.storageEngine === 'mongodb' && this.usersCol) {
      return this.usersCol.findOne({ email: normalized }, { projection: { _id: 0 } });
    }
    return this.localData?.users.find((u) => u.email.toLowerCase() === normalized) || null;
  }

  async findUserById(id: string): Promise<StoredUser | null> {
    if (this.storageEngine === 'mongodb' && this.usersCol) {
      return this.usersCol.findOne({ id }, { projection: { _id: 0 } });
    }
    return this.localData?.users.find((u) => u.id === id) || null;
  }

  async hasClaimedAdmin(): Promise<boolean> {
    if (this.storageEngine === 'mongodb' && this.usersCol) {
      const admin = await this.usersCol.findOne({
        role: 'admin',
        passwordHash: { $exists: true, $ne: '' },
      });
      return Boolean(admin);
    }
    return Boolean(
      this.localData?.users.some((u) => u.role === 'admin' && Boolean(u.passwordHash)),
    );
  }

  async createUser(user: StoredUser): Promise<UserProfile> {
    const cleanUser: StoredUser = {
      ...user,
      email: user.email.trim().toLowerCase(),
    };
    if (this.storageEngine === 'mongodb' && this.usersCol) {
      await this.usersCol.insertOne(cleanUser);
    } else if (this.localData) {
      this.localData.users.push(cleanUser);
      this.flushLocal();
    }
    return this.toSafeProfile(cleanUser);
  }

  async updateUserRole(userId: string, role: UserRole): Promise<UserProfile | null> {
    if (this.storageEngine === 'mongodb' && this.usersCol) {
      const res = await this.usersCol.findOneAndUpdate(
        { id: userId },
        { $set: { role } },
        { returnDocument: 'after', projection: { _id: 0 } },
      );
      return res ? this.toSafeProfile(res) : null;
    }
    if (!this.localData) return null;
    const idx = this.localData.users.findIndex((u) => u.id === userId);
    if (idx === -1) return null;
    this.localData.users[idx] = { ...this.localData.users[idx], role };
    this.flushLocal();
    return this.toSafeProfile(this.localData.users[idx]);
  }

  toSafeProfile(user: StoredUser): UserProfile {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      department: user.department,
      tier: user.tier,
      createdAt: user.createdAt,
    };
  }

  // ---- Tickets ----

  async getAllTickets(): Promise<Ticket[]> {
    if (this.storageEngine === 'mongodb' && this.ticketsCol) {
      return this.ticketsCol
        .find({}, { projection: { _id: 0 } })
        .sort({ createdAt: -1 })
        .toArray();
    }
    return [...(this.localData?.tickets || [])];
  }

  async getTicketById(id: string): Promise<Ticket | null> {
    if (this.storageEngine === 'mongodb' && this.ticketsCol) {
      return this.ticketsCol.findOne({ id }, { projection: { _id: 0 } });
    }
    return this.localData?.tickets.find((t) => t.id === id) || null;
  }

  async getNextTicketNumber(): Promise<string> {
    if (this.storageEngine === 'mongodb' && this.ticketsCol) {
      const count = await this.ticketsCol.countDocuments();
      return `INC-${1001 + count}`;
    }
    if (!this.localData) return `INC-${Date.now()}`;
    const num = this.localData.nextTicketNumber;
    this.localData.nextTicketNumber += 1;
    return `INC-${num}`;
  }

  async createTicket(ticket: Ticket): Promise<Ticket> {
    if (this.storageEngine === 'mongodb' && this.ticketsCol) {
      await this.ticketsCol.insertOne({ ...ticket });
      return ticket;
    }
    if (this.localData) {
      this.localData.tickets.unshift(ticket);
      this.flushLocal();
    }
    return ticket;
  }

  async saveTicket(updated: Ticket): Promise<Ticket> {
    if (this.storageEngine === 'mongodb' && this.ticketsCol) {
      await this.ticketsCol.replaceOne({ id: updated.id }, { ...updated });
      return updated;
    }
    if (this.localData) {
      const idx = this.localData.tickets.findIndex((t) => t.id === updated.id);
      if (idx !== -1) {
        this.localData.tickets[idx] = updated;
        this.flushLocal();
      }
    }
    return updated;
  }
}
