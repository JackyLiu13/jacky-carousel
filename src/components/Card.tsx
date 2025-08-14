import React, { useState } from 'react';
import './Card.css';

interface Exec {
  id: number;
  name: string;
  image: string;
  role: string;
  about: string;
  funFact: string;
}

interface CardProps {
  exec: Exec;
  controlledFlipped?: boolean;
  onCardClick?: () => void;
}

const Card = ({ exec, controlledFlipped, onCardClick }: CardProps) => {
  const [isFlipped, setIsFlipped] = useState(false);

  const handleClick = () => {
    if (onCardClick) {
      onCardClick();
      return;
    }
    setIsFlipped(!isFlipped);
  };

  return (
    <div className="card-container" onClick={handleClick}>
      <div className={`card ${(controlledFlipped ?? isFlipped) ? 'flipped' : ''}`}>
        {/* Front Side */}
        <div className="card-front">
          <div className="profile-image-container">
            <img 
              src={exec.image} 
              alt={exec.name}
              className="profile-image"
              loading="lazy"
            />
          </div>
          <h2 className="card-name">{exec.name}</h2>
          <p className="card-role">{exec.role}</p>
        </div>

        {/* Back Side */}
        <div className="card-back">
          <div className="card-section">
            <h3 className="card-section-title">About Me</h3>
            <p className="card-section-text">{exec.about}</p>
          </div>
          <div className="card-section">
            <h3 className="card-section-title">Fun Fact</h3>
            <p className="card-section-text">{exec.funFact}</p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Card;
