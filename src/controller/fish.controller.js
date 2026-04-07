import Fish from '../models/fish.model.js';
import redisClient from '../config/redis.js';
import fs from 'fs';
import path from 'path';
import { cloudinary, isCloudinaryConfigured } from '../config/cloudinary.js';

const fishUploadDir = path.join(process.cwd(), 'uploads', 'fish');
fs.mkdirSync(fishUploadDir, { recursive: true });

const getPublicBaseUrl = (req) => {
  const envBaseUrl = process.env.PUBLIC_API_URL || process.env.SERVER_URL || process.env.BASE_URL;
  if (envBaseUrl) {
    return envBaseUrl.replace(/\/$/, '');
  }

  if (!req) {
    return '';
  }

  const forwardedProto = req.get('x-forwarded-proto')?.split(',')[0]?.trim();
  const protocol = forwardedProto || req.protocol || 'http';
  return `${protocol}://${req.get('host')}`;
};

const normalizeUploadPath = (value) => {
  if (!value || typeof value !== 'string') {
    return value;
  }

  const cleaned = value.trim().replace(/\\/g, '/');

  if (/^https?:\/\//i.test(cleaned)) {
    return cleaned;
  }

  if (cleaned.startsWith('/uploads/')) {
    return cleaned;
  }

  if (cleaned.startsWith('uploads/')) {
    return `/${cleaned}`;
  }

  const uploadsIndex = cleaned.toLowerCase().indexOf('/uploads/');
  if (uploadsIndex >= 0) {
    return cleaned.slice(uploadsIndex);
  }

  return cleaned;
};

const toPublicImageUrl = (req, imagePath) => {
  if (!imagePath || typeof imagePath !== 'string') {
    return imagePath;
  }

  const normalizedPath = normalizeUploadPath(imagePath);

  if (/^https?:\/\//i.test(normalizedPath)) {
    return normalizedPath;
  }

  if (!normalizedPath.startsWith('/uploads/')) {
    return normalizedPath;
  }

  const baseUrl = getPublicBaseUrl(req);
  return baseUrl ? `${baseUrl}${normalizedPath}` : normalizedPath;
};

const addImageAlias = (fishDoc, req) => {
  const fish = typeof fishDoc.toObject === 'function' ? fishDoc.toObject() : fishDoc;
  const rawImage =
    fish.imageUrl ||
    fish.image ||
    fish.photo ||
    (Array.isArray(fish.images) ? fish.images[0] : undefined) ||
    fish.thumbnail;

  const publicImageUrl = toPublicImageUrl(req, rawImage);

  if (publicImageUrl) {
    fish.imageUrl = publicImageUrl;
    fish.image = publicImageUrl;
    fish.photo = publicImageUrl;
    fish.thumbnail = publicImageUrl;
    fish.images = [publicImageUrl];
  }

  return fish;
};

const isHttpUrl = (value) => {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch (err) {
    return false;
  }
};

const persistBase64Image = async (value) => {
  const dataUriMatch = value.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);

  let mimeType = 'image/jpeg';
  let base64Data = value;

  if (dataUriMatch) {
    mimeType = dataUriMatch[1];
    base64Data = dataUriMatch[2];
  }

  const extensionMap = {
    'image/jpeg': 'jpg',
    'image/jpg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/gif': 'gif',
  };

  const ext = extensionMap[mimeType] || 'jpg';
  const filename = `${Date.now()}-${Math.round(Math.random() * 1e9)}.${ext}`;
  const absolutePath = path.join(fishUploadDir, filename);

  await fs.promises.writeFile(absolutePath, Buffer.from(base64Data, 'base64'));

  return `/uploads/fish/${filename}`;
};

const uploadImageToCloudinary = async (input) => {
  const result = await cloudinary.uploader.upload(input, {
    folder: 'fishmandi/fish',
    resource_type: 'image',
  });

  return result.secure_url;
};

const getUploadedFile = (req) => {
  if (req.file) {
    return req.file;
  }

  if (!req.files || typeof req.files !== 'object') {
    return undefined;
  }

  const acceptedFields = ['image', 'imageUrl', 'photo', 'file'];

  for (const field of acceptedFields) {
    const maybeFiles = req.files[field];
    if (Array.isArray(maybeFiles) && maybeFiles[0]) {
      return maybeFiles[0];
    }
  }

  return undefined;
};

const resolveImageUrl = async (req) => {
  const uploadedFile = getUploadedFile(req);

  if (uploadedFile) {
    if (!isCloudinaryConfigured) {
      return `/uploads/fish/${uploadedFile.filename}`;
    }

    try {
      return await uploadImageToCloudinary(uploadedFile.path);
    } finally {
      if (uploadedFile.path && fs.existsSync(uploadedFile.path)) {
        await fs.promises.unlink(uploadedFile.path);
      }
    }
  }

  const rawImage = req.body.imageUrl || req.body.image;
  if (!rawImage || typeof rawImage !== 'string') {
    return undefined;
  }

  const image = rawImage.trim();
  if (!image) return undefined;

  const normalizedPath = normalizeUploadPath(image);

  if (typeof normalizedPath === 'string' && normalizedPath.startsWith('/uploads/')) {
    return normalizedPath;
  }

  if (isHttpUrl(normalizedPath)) {
    return normalizedPath;
  }

  if (image.startsWith('data:image/')) {
    if (isCloudinaryConfigured) {
      return uploadImageToCloudinary(image);
    }
    return persistBase64Image(image);
  }

  const looksLikeBase64 = /^[A-Za-z0-9+/=\r\n]+$/.test(image) && image.length > 100;
  if (looksLikeBase64) {
    if (isCloudinaryConfigured) {
      return uploadImageToCloudinary(`data:image/jpeg;base64,${image}`);
    }
    return persistBase64Image(image);
  }

  return undefined;
};

const deleteKeysByPattern = async (pattern) => {
  const keys = await redisClient.keys(pattern);
  if (keys.length > 0) {
    await redisClient.del(keys);
  }
};

/**
 * GET /api/fish
 * Public — used by buyer portal (map.html) to browse available fish
 * Query params: category, inStock, search
 */
export const getAllFish = async (req, res, next) => {
  try {
    const { category, inStock, search } = req.query;
    const cacheKey = `fish:list:${JSON.stringify({ category, inStock, search })}`;

    // Check cache first
    const cached = await redisClient.get(cacheKey);
    if (cached) {
      const cachedFish = JSON.parse(cached);
      const responseData = cachedFish.map((fish) => addImageAlias(fish, req));
      return res.json({ success: true, count: responseData.length, source: 'cache', data: responseData });
    }

    const filter = { isActive: true };

    if (category) filter.category = category;
    if (inStock !== undefined) filter.inStock = inStock === 'true';
    if (search) filter.name = { $regex: search, $options: 'i' };

    const fish = await Fish.find(filter).sort({ createdAt: -1 });
    const responseData = fish.map((item) => addImageAlias(item, req));

    // Cache for 5 minutes
    await redisClient.setEx(cacheKey, 300, JSON.stringify(responseData));

    res.json({ success: true, count: responseData.length, source: 'db', data: responseData });
  } catch (err) {
    next(err);
  }
};

/**
 * GET /api/fish/:id
 */
export const getFishById = async (req, res, next) => {
  try {
    const cacheKey = `fish:${req.params.id}`;

    // Check cache first
    const cached = await redisClient.get(cacheKey);
    if (cached) {
      const responseData = addImageAlias(JSON.parse(cached), req);
      return res.json({ success: true, source: 'cache', data: responseData });
    }

    const fish = await Fish.findById(req.params.id);
    if (!fish) {
      res.status(404);
      throw new Error('Fish not found');
    }

    // Cache for 10 minutes
    const responseData = addImageAlias(fish, req);
    await redisClient.setEx(cacheKey, 600, JSON.stringify(responseData));

    res.json({ success: true, source: 'db', data: responseData });
  } catch (err) {

    // Invalidate the fish list cache
    await deleteKeysByPattern('fish:list:*');

    next(err);
  }
};

/**
 * POST /api/fish                    [Admin]
 * Create new fish entry (Add Fish modal)
 */
export const createFish = async (req, res, next) => {
  try {
    const { name, emoji, category, pricePerKg, availableQty, description, inStock } = req.body;
    const uploadedImageUrl = await resolveImageUrl(req);
    const fish = await Fish.create({
      name,
      emoji,
      category,
      pricePerKg,
      availableQty,
      description,
      imageUrl: uploadedImageUrl,
      inStock,
    });

    await deleteKeysByPattern('fish:list:*');

    res.status(201).json({ success: true, data: addImageAlias(fish, req) });
  } catch (err) {
    next(err);
  }
};

/**
 * PUT /api/fish/:id                 [Admin]
 * Edit fish (pencil icon)
 */
export const updateFish = async (req, res, next) => {
  try {
    const updateData = { ...req.body };
    delete updateData.image;

    const uploadedImageUrl = await resolveImageUrl(req);
    if (uploadedImageUrl) {
      updateData.imageUrl = uploadedImageUrl;
    }

    const fish = await Fish.findByIdAndUpdate(req.params.id, updateData, { new: true, runValidators: true });

    // Invalidate cache
    await redisClient.del(`fish:${req.params.id}`);
    await deleteKeysByPattern('fish:list:*');

    if (!fish) {
      res.status(404);
      throw new Error('Fish not found');
    }
    res.json({ success: true, data: addImageAlias(fish, req) });
  } catch (err) {
    next(err);
  }
};

/**

    // Invalidate cache on update
    await redisClient.del(`fish:${req.params.id}`);
    await redisClient.del('fish:list:*');
 * PATCH /api/fish/:id/toggle-stock  [Admin]
 * Toggle availability switch
 */
export const toggleStock = async (req, res, next) => {
  try {
    const fish = await Fish.findById(req.params.id);
    if (!fish) {
      res.status(404);
      throw new Error('Fish not found');
    }
    fish.inStock = req.body.inStock ?? !fish.inStock;
    await fish.save();
    await deleteKeysByPattern('fish:list:*');
    res.json({ success: true, data: fish });
  } catch (err) {
    next(err);
  }
};

/**
 * DELETE /api/fish/:id              [Admin]
 * Soft-delete (trash icon)
 */
export const deleteFish = async (req, res, next) => {
  try {
    const fish = await Fish.findByIdAndUpdate(req.params.id, { isActive: false }, { new: true });
    if (!fish) {
      res.status(404);
      throw new Error('Fish not found');
    }
    await deleteKeysByPattern('fish:list:*');
    res.json({ success: true, message: 'Fish removed from inventory' });
  } catch (err) {
    next(err);
  }
};