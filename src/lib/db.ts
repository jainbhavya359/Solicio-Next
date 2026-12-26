import mongoose from "mongoose";
import { attachMongooseTelemetry, type MongooseLike } from "@tracedock-dev/nextjs";

attachMongooseTelemetry(mongoose as unknown as MongooseLike);