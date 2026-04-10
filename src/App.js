import React, { useState, useCallback } from "react";
import axios from "axios";
import { useDropzone } from "react-dropzone";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { 
  FilePlus, 
  GripVertical, 
  Trash2, 
  Download, 
  Loader2,
  FileText
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import "./App.css";

// --- Sortable Item Component ---
function SortableFileItem({ file, index, onRemove }) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging
  } = useSortable({ id: file.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    zIndex: isDragging ? 10 : 1,
    opacity: isDragging ? 0.6 : 1,
  };

  const formatSize = (bytes) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  return (
    <div 
      ref={setNodeRef} 
      style={style} 
      className={`file-item ${isDragging ? 'dragging' : ''}`}
      {...attributes}
      {...listeners}
    >
      <div className="file-index">{index + 1}</div>
      
      <div className="file-item-icon">
        <FileText size={24} color="#6366f1" />
      </div>

      <div className="file-item-info">
        <div className="file-name">{file.name}</div>
        <div className="file-size">{formatSize(file.size)}</div>
      </div>

      <button 
        className="remove-btn" 
        onClick={(e) => {
          e.stopPropagation(); // Prevent drag start when clicking remove
          onRemove(file.id);
        }}
        title="Remove file"
        onPointerDown={(e) => e.stopPropagation()} // Crucial for dnd-kit to not start drag
      >
        <Trash2 size={18} />
      </button>
    </div>
  );
}

// --- Main App Component ---
function App() {
  const [files, setFiles] = useState([]);
  const [isMerging, setIsMerging] = useState(false);

  // Drag and Drop sensors
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  // Handle file drops
  const onDrop = useCallback((acceptedFiles) => {
    const newFiles = acceptedFiles.map(file => ({
      id: `${file.name}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      file: file,
      name: file.name,
      size: file.size
    }));
    setFiles(prev => [...prev, ...newFiles]);
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'application/pdf': ['.pdf']
    }
  });

  // Handle reordering
  const handleDragEnd = (event) => {
    const { active, over } = event;

    if (active.id !== over.id) {
      setFiles((items) => {
        const oldIndex = items.findIndex(item => item.id === active.id);
        const newIndex = items.findIndex(item => item.id === over.id);
        return arrayMove(items, oldIndex, newIndex);
      });
    }
  };

  // Remove file
  const removeFile = (id) => {
    setFiles(prev => prev.filter(f => f.id !== id));
  };

  // Merge PDFs
  const handleMerge = async () => {
    if (files.length < 2) return;

    setIsMerging(true);
    const formData = new FormData();

    files.forEach((fileObj) => {
      formData.append("files[]", fileObj.file);
    });

    try {
      const res = await axios.post("http://localhost:3000/api/v1/merge", formData, {
        responseType: "blob",
      });

      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", "merged.pdf");
      document.body.appendChild(link);
      link.click();
      window.URL.revokeObjectURL(url);
      
      // Optional: Clear files after success
      // setFiles([]);
    } catch (err) {
      console.error(err);
      alert("Merge failed. Please ensure the backend is running at http://localhost:3000");
    } finally {
      setIsMerging(false);
    }
  };

  return (
    <div className="app-container">
      <div className="card">
        <header className="header">
          <h1>PDF Merger</h1>
          <p>Combine multiple PDF files into one beautiful document.</p>
        </header>

        <div 
          {...getRootProps()} 
          className={`dropzone ${isDragActive ? 'active' : ''}`}
        >
          <input {...getInputProps()} />
          <div className="dropzone-icon">
            <FilePlus size={48} strokeWidth={1.5} />
          </div>
          {isDragActive ? (
            <p>Drop the PDFs here...</p>
          ) : (
            <>
              <p><strong>Click to upload</strong> or drag and drop</p>
              <p style={{ fontSize: '0.85rem' }}>Only PDF files are supported</p>
            </>
          )}
        </div>

        <div className="file-list">
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={files.map(f => f.id)}
              strategy={verticalListSortingStrategy}
            >
              <AnimatePresence>
                {files.map((file, index) => (
                  <motion.div
                    key={file.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    transition={{ duration: 0.2 }}
                  >
                    <SortableFileItem 
                      file={file} 
                      index={index}
                      onRemove={removeFile} 
                    />
                  </motion.div>
                ))}
              </AnimatePresence>
            </SortableContext>
          </DndContext>
        </div>

        <div className="actions">
          <button
            className="merge-btn"
            onClick={handleMerge}
            disabled={files.length < 2 || isMerging}
          >
            {isMerging ? (
              <>
                <Loader2 className="loading-spinner" size={20} />
                Merging...
              </>
            ) : (
              <>
                <Download size={20} />
                Merge & Download
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

export default App;
